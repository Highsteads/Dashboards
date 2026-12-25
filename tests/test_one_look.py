#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_one_look.py
# Description: One set of colours, sizes and corners on every page. Reads each
#              page, sheet and script and finds: a typed colour, a text size
#              off the six, a weight off the two, spaced capitals, a corner off
#              the list, a shadow, and a shared name set outside the one sheet
#              of values. Holds each page's own style to a cap that may only
#              go down (tests/fixtures/look_caps.json).
# Author:      CliveS & Claude Sonnet 5.6
# Date:        22-12-2026
# Version:     1.0
import json
import re
from pathlib import Path


TESTS = Path(__file__).resolve().parent
PAGES = TESTS.parents[0] / "Dashboards.indigoPlugin/Contents/Resources/static/pages"
CAPS = TESTS / "fixtures/look_caps.json"
THEME = "dashboards-theme.css"

# Not this rule's business: libraries, and a third party's flow card, which
# draws its own picture of a house with words laid over it.
NOT_OURS = re.compile(r"\.umd\.|\.min\.js$|^sigenergy-flow-card\.js$")


def _owned():
    out = []
    for f in sorted(PAGES.glob("*.html")) + sorted(PAGES.glob("*.css")) + sorted(PAGES.glob("*.js")):
        if f.name == THEME or NOT_OURS.search(f.name):
            continue
        out.append(f)
    return out


def _bare(text):
    """The text without comments, keeping the line numbers."""
    blank = lambda m: re.sub(r"[^\n]", " ", m.group(0))
    text = re.sub(r"/\*.*?\*/", blank, text, flags=re.S)
    text = re.sub(r"<!--.*?-->", blank, text, flags=re.S)
    return re.sub(r"(?m)^\s*//[^\n]*", blank, text)


# dashboards-blocks.css is the drawing itself set down as blocks: its headline
# spacing, the round of its bars, the 11px round its choices and the knob's edge
# are the drawing's own, so the shape rules below leave it alone.
def _blocks(name, line):
    return name == "dashboards-blocks.css"


def _find(pattern, allowed=lambda name, line: False, flags=0):
    found = []
    for f in _owned():
        for n, line in enumerate(_bare(f.read_text(encoding="utf-8")).splitlines(), 1):
            for m in re.finditer(pattern, line, flags):
                if not allowed(f.name, line):
                    found.append(f"{f.name}:{n}: {m.group(0).strip()}")
    return found


# A colour a page may type, and why.
TYPED_ALLOWED = [
    # the browser's own bar takes the page's colour, and a <meta> cannot read a name
    ("*.html", r'<meta name="theme-color"'),
    # a lamp's own colour, worked out from what the lamp reports
    ("room.html", r"`rgb\(\$\{r\},\$\{g\},\$\{b\}\)`"),
    # the colour picker: its starting colour, and the white it reads back
    ("room.html", r'hex: "#ffaa55"'),
    ("room.html", r'<span id="rgb-hex">#ffffff</span>'),
    # the switch knob and the shade under it, in the shared blocks
    ("dashboards-blocks.css", r"background:#fff|rgba\(0,0,0,\.[0-9]+\)"),
]


def _typed_allowed(name, line):
    return any((f == name or (f == "*.html" and name.endswith(".html"))) and re.search(p, line)
               for f, p in TYPED_ALLOWED)


def test_no_typed_colour():
    hexed = r"(?<![&\w-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])"
    funcs = r"\b(?:rgba?|hsla?)\(\s*[\d$]"
    named = r"(?<![-\w.])(?:color|background|background-color|border-color|fill|stroke)\s*:\s*(?:white|black|red|green|blue|grey|gray|orange)\b"
    found = [x for x in _find(f"{hexed}|{funcs}|{named}", _typed_allowed)
             # "#1234" in a sentence or an anchor is not a colour
             if not re.search(r":\d+: #(?:add|bad|def|cab|dad)$", x)]
    assert not found, "use a name from dashboards-theme.css:\n" + "\n".join(found)


def test_text_is_one_of_six_sizes():
    # The words of the bar at a phone's foot grow no further than a twenty-fifth of
    # its width: five of them share it, and "Cameras" ran out of its own at 320 px.
    # A tile's words are as large as its longest word lets them be, and never under 12 px.
    css = [x for x in _find(r"(?<![-\w])font-size\s*:(?!\s*(?:var\(--t-(?:caption|small|body|title|figure|answer)\)|inherit\b|0\b))[^;\"'}<]+")
           if not re.match(r"dashboards-chrome\.css:\d+: font-size: min\(var\(--t-caption\), 4vw\)$", x)
           and not re.match(r"dashboards-blocks\.css:\d+: font-size:max\(12px,min\(var\(--t-small\),var\(--fit,100vw\)\)\)$", x)]
    short = _find(r"(?<![-\w])font\s*:\s*(?=[^;{}]*\d(?:px|rem|em|pt)\b)[^;{}\"]+")
    attrs = _find(r"""\bfont-size=["'](?!1[23]["'])[0-9.]+""")
    charts = _find(r"\bfont\s*:\s*\{[^}]*\bsize\s*:\s*(?!12\b)[0-9.]+")
    # sizes worked out in a script: font-size="' + (x ? 10 : 11) + '"
    built = _find(r"""font-size=["']'\s*\+\s*\([^)]*?(?<![\w.])(?:[0-9]|1[014])(?![\w.])[^)]*\)""")
    found = css + short + attrs + charts + built
    assert not found, "six sizes, --t-caption to --t-answer:\n" + "\n".join(found)


def test_two_weights_and_sentence_case():
    weights = _find(r"""(?<![-\w])font-weight\s*[:=](?!\s*["']?(?:400|600|inherit|normal)\b)\s*["']?(?:\d+|bold\w*|lighter)""")
    short = _find(r"(?<![-\w])font\s*:\s*(?:italic\s+)?(?:bold|[1235789]00|650)\b")
    caps = _find(r"text-transform\s*:\s*(?:uppercase|capitalize)")
    spaced = _find(r"letter-spacing\s*:(?!\s*(?:normal|0)\b)[^;\"'}]+", _blocks)
    found = weights + short + caps + spaced
    assert not found, "weights 400 and 600, and sentence case:\n" + "\n".join(found)
    # <b> has a weight of its own in every browser, 700, so a block that uses one says 600.
    rules = re.findall(r"([^{}]*[ >]b)\{([^}]*)\}", _bare((PAGES / "dashboards-blocks.css").read_text(encoding="utf-8")))
    said = {sel.strip().split(".")[-1].split()[0] for sel, body in rules if "font-weight:600" in body}
    unsaid = [sel.strip() for sel, body in rules if "font-weight:600" not in body and not any(f".{name}" in sel for name in said)]
    assert rules and not unsaid, f"a bold element with the browser's own weight: {unsaid}"


def _corner_ok(value):
    for part in value.replace("!important", "").split():
        if re.fullmatch(r"var\(--r-(?:control|card|pill)\)|0|50%|inherit|/", part):
            continue
        m = re.fullmatch(r"([0-9.]+)px", part)
        if not (m and float(m.group(1)) <= 5):        # bars and dots
            return False
    return True


def test_two_corners_and_round():
    found = [x for x in _find(r"border(?:-[a-z]+)*-radius\s*:\s*[^;\"'}]+")
             if not _corner_ok(x.split(":", 3)[-1].strip()) and not x.startswith("dashboards-blocks.css")]
    found += _find(r"\bborderRadius\s*:\s*(?:[6-9]|\d\d+)\b")
    assert not found, "two corners (9 and 14) and round:\n" + "\n".join(found)


def test_no_shadows_but_a_dialog_or_menu():
    found = _find(r"(?:box|text)-shadow\s*:(?!\s*(?:none\b|var\(--(?:card-lift|lift-menu|lift-dialog)\)))[^;\"'}]+", _blocks)
    found += _find(r"drop-shadow\(")
    assert not found, "no shadows:\n" + "\n".join(found)


def _theme_names():
    return set(re.findall(r"(?m)(?:^|[;{])\s*(--[a-z0-9-]+)\s*:", _bare((PAGES / THEME).read_text(encoding="utf-8"))))


def test_shared_names_are_set_only_in_the_theme():
    names = _theme_names()
    assert len(names) > 60, "the theme was not read"
    found = []
    for f in _owned():
        if f.name == "dashboards-blocks.css":
            continue            # its phone sizes repeat the theme's own
        for n, line in enumerate(_bare(f.read_text(encoding="utf-8")).splitlines(), 1):
            for name in re.findall(r"(?:^|[;{\"'])\s*(--[a-z0-9-]+)\s*:", line):
                if name in names:
                    found.append(f"{f.name}:{n}: {name}")
            for name in re.findall(r"""setProperty\(\s*["'](--[a-z0-9-]+)""", line):
                if name in names:
                    found.append(f"{f.name}:{n}: {name}")
    assert not found, "set it in dashboards-theme.css:\n" + "\n".join(found)


# 3.115.0: every page is drawn on the blocks, so the sheets that stood in for them and the
# second names of the theme's values went. None may come back, nor a name that nothing sets:
# a browser drops such a colour without a word.
GONE_FILES = ("dashboards-bridge.css", "dashboards-controls.css")
GONE_NAMES = """bg card-bg card-bg-alt border border-soft track off-color text-secondary text-muted on-color ok green soc err
    red amber now sel-blue wait-red solar bat bat-chg bat-dis grid-imp grid-exp home-load chart-export chart-bill move
    shadow shadow-hover hero-grad money-grad r-xs r-sm r-md r-lg r-xl""".split()


def test_the_old_sheets_are_gone():
    for name in GONE_FILES:
        assert not (PAGES / name).exists(), name
    named = [f"{f.name}: {g}" for f in _owned() + [PAGES / THEME] for g in GONE_FILES if g in f.read_text(encoding="utf-8")]
    assert not named, named


def test_the_old_names_are_gone():
    assert len(GONE_NAMES) == 38
    names = "|".join(GONE_NAMES)
    found = _find(rf"--(?:{names})(?![\w-])") + [f"{THEME}: --{n}" for n in GONE_NAMES if f"--{n}" in _theme_names()]
    assert not found, "each has one name now, in dashboards-theme.css:\n" + "\n".join(found)


def _set_somewhere():
    """Names a page or a script sets for itself, and those a script sets as it runs."""
    names = _theme_names()
    for f in _owned():
        text = _bare(f.read_text(encoding="utf-8"))
        names |= set(re.findall(r"""(?:^|[;{"'`\s])(--[a-z][\w-]*)\s*:""", text))
        names |= set(re.findall(r"""setProperty\(\s*["'](--[a-z][\w-]*)""", text))
    return names


def test_every_name_a_page_uses_is_set():
    known, unknown = _set_somewhere(), []
    for f in _owned() + [PAGES / THEME]:
        for n, line in enumerate(_bare(f.read_text(encoding="utf-8")).splitlines(), 1):
            for name, end in re.findall(r"var\(\s*(--[a-z][\w-]*)\s*([,)])", line):
                if name not in known and end == ")":        # var(--x, 4px) says what to use where there is none
                    unknown.append(f"{f.name}:{n}: {name}")
    assert not unknown, "nothing sets it, so the browser drops the line:\n" + "\n".join(unknown)


def _style_bytes(path):
    text = path.read_text(encoding="utf-8")
    blocks = sum(len(b.encode()) for b in re.findall(r"<style[^>]*>(.*?)</style>", text, re.S))
    inline = sum(len(m[1].encode()) for m in re.findall(r"""\sstyle=(["'])(.*?)\1""", text))
    return blocks + inline


def test_a_pages_own_style_only_shrinks():
    caps = json.loads(CAPS.read_text(encoding="utf-8"))
    over, slack = [], []
    for f in sorted(PAGES.glob("*.html")):
        size = _style_bytes(f)
        cap = caps.get(f.name, 0)
        if size > cap:
            over.append(f"{f.name}: {size} bytes of its own style, cap {cap}")
        elif cap - size > 400:
            slack.append(f"{f.name}: now {size}, cap {cap}")
    assert not over, ("a page's own style may only shrink; put the rule in a shared sheet:\n"
                      + "\n".join(over))
    assert not slack, "a page shrank: lower its cap in tests/fixtures/look_caps.json:\n" + "\n".join(slack)


def test_every_chart_writes_in_the_one_type():
    ui = (PAGES / "dashboards-ui.js").read_text(encoding="utf-8")
    assert "C.defaults.font.size = 12;" in ui and "C.defaults.font.family = cssVar('--font-ui'" in ui
    assert "chartType(C);" in ui
    for f in _owned():
        text = f.read_text(encoding="utf-8")
        if re.search(r"new (?:root\.)?Chart\(", text):
            assert "chartType(" in text, f"{f.name} makes a chart without DashUI.chartType"


def test_every_timeline_lane_has_a_colour_from_the_theme():
    server = (TESTS.parents[0] / "Dashboards.indigoPlugin/Contents/Server Plugin/history_mixin.py").read_text(encoding="utf-8")
    sent = set(re.findall(r'\(\s*"(\w+)",\s*"[^"]+",\s*"\w+",\s*"\w+",\s*"#[0-9a-f]{6}"\)', server))
    assert len(sent) >= 4, "the server's lanes were not read"
    page = (PAGES / "timeline.html").read_text(encoding="utf-8")
    table = re.search(r"const LANE_COLOURS = \{(.*?)\};", page, re.S)
    named = dict(re.findall(r'(\w+):"var\((--[a-z0-9-]+)\)"', table.group(1)))
    assert sent <= set(named), sent - set(named)
    assert set(named.values()) <= _theme_names()
    assert not re.search(r"\{(?:lane|l)\.colour\b", page), "a lane drawn in the server's typed colour"


def test_a_room_slider_may_shrink_with_its_card():
    # a range input has a width of its own and would push "0%" out of a narrow card:
    # the shared dimmer row lets it shrink, and the page's slider stands in one
    blocks = (PAGES / "dashboards-blocks.css").read_text(encoding="utf-8")
    assert ".d-dimmer input{flex:1;min-width:0;" in blocks
    # a room draws the shared lamp since 3.110.0, which has the slider in that row
    assert '<div class="d-dimmer"><input type="range"' in (PAGES / "dashboards-controls.js").read_text(encoding="utf-8")
    s = (PAGES / "room.html").read_text(encoding="utf-8")
    assert "DashTile.lamp(" in s and not re.search(r'type="range"(?![^>]*id="ct-slider")', s), "the page has no lamp's slider of its own"


def test_a_sheet_over_a_page_has_the_pages_own_text():
    # a <dialog> stands outside <main>, so it had the browser's sizes: 22 px bold for its
    # name and 13.3 px Arial on its buttons, beside a page with six sizes and two weights
    loose = []
    for path in sorted(PAGES.glob("*.html")):
        page = path.read_text(encoding="utf-8")
        if '<main class="d-page' not in page:
            continue
        inside = "".join(re.findall(r"<main\b.*?</main>", page, re.S))
        for tag in re.findall(r"<dialog\b[^>]*>", page):
            if tag not in inside and not re.search(r'class="(?:[^"]* )?d-page[ "]', tag):
                loose.append(f"{path.name}: {tag}")
    assert not loose, "\n".join(loose)


def test_a_camera_without_a_picture_is_one_plain_box():
    """A browser draws a thin frame of its own round an image that has no picture: a light line on the dark page."""
    css = (PAGES / "dashboards-blocks.css").read_text(encoding="utf-8")
    assert re.search(r"\.home-cam-frame img:not\(\[src\]\)\{visibility:hidden\}", css)


def test_a_narrow_column_of_a_room_breaks_no_name_in_two():
    # "Battery 100%" beside a window's name left it 60 px at 700 wide: "Right Windo", "w". In rem, so a
    # person's larger text counts: at 130% on a tablet a cupboard door's name stood in three lines.
    style = "".join(re.findall(r"<style[^>]*>(.*?)</style>", (PAGES / "room.html").read_text(encoding="utf-8"), re.S))
    assert re.search(r"\.d-stack > section \{[^}]*container-type: inline-size", style), "each group is measured by its own width"
    narrow = re.search(r"@container \(max-width: ([\d.]+)rem\) \{(.*?)\n\}", style, re.S)
    # 24 rem since the checks of 3.110.0: beside "Battery 65%" the one sentence broke, "Shut. Heard 19", "minutes ago".
    assert narrow and 358 < float(narrow.group(1)) * 16 <= 400, "on a phone the battery stands under the sentence, which stays whole"
    assert re.search(r"#g-openings \.d-row \{[^}]*flex-wrap: wrap", narrow.group(2)) and re.search(r"#g-openings \.d-end \{ order: 1; flex: 0 0 100%", narrow.group(2))


def test_every_movement_names_a_timing_a_browser_knows():
    """"ease-out-out" is no timing: the browser drops the whole line, and the movement with it."""
    known = {"ease", "ease-in", "ease-out", "ease-in-out"}
    wrong = []
    for path in sorted(PAGES.glob("*.*")):
        if path.suffix not in {".html", ".css", ".js"} or "min.js" in path.name:
            continue
        for word in re.findall(r"(?<![\w-])ease(?:-[a-z]+)*(?![\w-])", path.read_text(encoding="utf-8")):
            if word not in known:
                wrong.append(f"{path.name}: {word}")
    assert not wrong, wrong
