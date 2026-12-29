#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_docs_site.py
# Description: The documentation site (docs/, GitHub Pages) and the README
#              front page stay in step with the plugin and with each other:
#              the README's "What's new" is the head of docs/changelog.md,
#              verbatim; every page the bundle ships has a page of notes and
#              the notes index lists it; every doc carries the front matter
#              the theme needs; every local link and image resolves; the
#              site config points at this repository; and the README says
#              where the site is. Nothing here can name a house.
#              1.1: the architecture page names every request the plugin
#              answers. 1.2: a link to a heading finds the heading, and the
#              notes on Settings have every card of that page. 1.3: each
#              page's notes have a picture of it, no picture is left over, and
#              each one's words say that the house in it is made up.
# Author:      CliveS & Claude Fable 5.1; Claude Opus 5.6 (1.1 to 1.3)
# Date:        11-09-2026; 23-12-2026 (1.1, 1.2); 25-12-2026 (1.3)
# Version:     1.3

import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

ROOT      = Path(__file__).resolve().parents[1]
README    = ROOT / "README.md"
DOCS      = ROOT / "docs"
CHANGELOG = DOCS / "changelog.md"
PAGES     = ROOT / "Dashboards.indigoPlugin/Contents/Resources/static/pages"
SITE_URL  = "https://highsteads.github.io/Dashboards/"

# A version-stamped entry: "**3.13.1** (10-Sep-2026) - text", at the start of a line.
_ENTRY_RE = re.compile(r"^\*\*(\d+(?:\.\d+)+)\*\*", re.M)

# Bundle pages that are documented under a different slug.
_SLUG = {"index": "hub"}


def _entries(text):
    """[(version, body)] in document order, body whitespace-normalised."""
    hits = list(_ENTRY_RE.finditer(text))
    out = []
    for i, m in enumerate(hits):
        end = hits[i + 1].start() if i + 1 < len(hits) else len(text)
        out.append((m.group(1), " ".join(text[m.start():end].split())))
    return out


def _section(text, heading):
    """The body of `## heading` up to the next heading of the same or a higher level."""
    m = re.search(r"^##\s+" + re.escape(heading) + r"\s*$", text, re.M)
    assert m, f"README has no '## {heading}' section"
    rest = text[m.end():]
    nxt = re.search(r"^#{1,2}\s+\S", rest, re.M)
    return rest[:nxt.start()] if nxt else rest


def _front_matter(path):
    text = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    assert m, f"{path.relative_to(ROOT)}: no front matter"
    fm = {}
    for line in m.group(1).splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            fm[k.strip()] = v.strip()
    return fm, text[m.end():]


# ── the README and the changelog ────────────────────────────────────────

def test_whats_new_is_the_head_of_the_changelog_verbatim():
    """The README shows the newest few entries; the changelog holds them all.
    The two must not be allowed to drift by a word — a fix applied to one
    and not the other is exactly the kind of thing nobody notices."""
    readme = _entries(_section(README.read_text(encoding="utf-8"), "What's new"))
    full = _entries(CHANGELOG.read_text(encoding="utf-8"))
    # The section says "The three most recent releases", so it must carry three:
    # a 1-5 range let Claude Bridge 3.2.1 drop two entries at once unnoticed.
    assert len(readme) == 3, f"README What's new carries {len(readme)} entries; it promises three"
    assert len(full) > 100, "the changelog lost its history"
    assert [v for v, _ in readme] == [v for v, _ in full[:len(readme)]], (
        f"README What's new versions {[v for v, _ in readme]} are not the head of the changelog "
        f"{[v for v, _ in full[:len(readme)]]}")
    for (v, a), (_, b) in zip(readme, full):
        assert a == b, f"entry {v} differs between README and docs/changelog.md"


def test_changelog_is_newest_first_and_never_repeats():
    versions = [tuple(int(x) for x in v.split(".")) for v, _ in _entries(CHANGELOG.read_text(encoding="utf-8"))]
    assert versions == sorted(versions, reverse=True), "changelog entries are not newest-first"
    assert len(versions) == len(set(versions)), "a version appears twice in the changelog"


def test_readme_points_at_the_site_and_the_site_at_the_repo():
    readme = README.read_text(encoding="utf-8")
    assert SITE_URL in readme, "README does not link to the documentation site"
    cfg = (DOCS / "_config.yml").read_text(encoding="utf-8")
    assert re.search(r"^baseurl:\s*/Dashboards\s*$", cfg, re.M), "docs/_config.yml baseurl must be /Dashboards"
    assert re.search(r"^url:\s*https://highsteads\.github\.io\s*$", cfg, re.M)
    assert re.search(r"^remote_theme:\s*\S+", cfg, re.M), "no theme declared"
    assert "github.com/Highsteads/Dashboards" in cfg


# ── every page has notes ────────────────────────────────────────────────

def _shipped_pages():
    from conftest import redirect_pages
    skip = redirect_pages(PAGES)                     # an old address kept only to forward (v3.33.0)
    return sorted(p.stem for p in PAGES.glob("*.html") if p.name not in skip)


def _where_they_went():
    """The notes of a page that is now only a redirect: it may keep a short one, out
    of the menu of the site, that says where the page went (3.113.0)."""
    from conftest import redirect_pages
    out = set()
    for name in redirect_pages(PAGES):
        note = DOCS / "pages" / (Path(name).stem + ".md")
        if not note.exists():
            continue
        fm, body = _front_matter(note)
        to = re.search(r'<a href="([\w-]+)\.html', (PAGES / name).read_text(encoding="utf-8")).group(1)
        assert f"]({to}.md)" in body, f"{note.name} does not say that the page is now {to}.html"
        assert fm.get("nav_exclude") == "true", f"{note.name} is still in the site's menu"
        assert len(body) < 2500, f"{note.name} still describes a page that is gone"
        out.add(note.stem)
    return out


def test_cost_and_savings_say_where_they_went():
    assert {"cost", "savings"} <= _where_they_went()


def test_the_scan_saw_the_bundle():
    assert len(_shipped_pages()) >= 20, _shipped_pages()


def test_every_shipped_page_has_a_page_of_notes_and_nothing_else_does():
    want = {_SLUG.get(s, s) for s in _shipped_pages()}
    have = {p.stem for p in (DOCS / "pages").glob("*.md")} - {"index"} - _where_they_went()
    assert want == have, f"missing notes: {sorted(want - have)}; notes with no page: {sorted(have - want)}"


def test_the_notes_index_lists_every_page():
    index = (DOCS / "pages/index.md").read_text(encoding="utf-8")
    for slug in {_SLUG.get(s, s) for s in _shipped_pages()}:
        assert f"]({slug}.md)" in index, f"pages/index.md does not link {slug}.md"


def test_every_doc_has_the_front_matter_the_theme_needs():
    docs = sorted(DOCS.rglob("*.md"))
    assert len(docs) >= 30, len(docs)
    for path in docs:
        fm, body = _front_matter(path)
        assert fm.get("title"), f"{path.relative_to(ROOT)}: no title"
        assert body.lstrip().startswith("# "), f"{path.relative_to(ROOT)}: body must open with a heading"
        if path.parent.name == "pages" and path.stem != "index":
            assert fm.get("parent") == "Every page", f"{path.relative_to(ROOT)}: parent must be 'Every page'"
            assert fm.get("nav_order", "").isdigit(), f"{path.relative_to(ROOT)}: nav_order"
        else:
            assert fm.get("nav_order", "").isdigit(), f"{path.relative_to(ROOT)}: nav_order"


def test_the_architecture_page_names_every_request_the_plugin_answers():
    actions = ET.parse(ROOT / "Dashboards.indigoPlugin/Contents/Server Plugin/Actions.xml").getroot()
    names = [a.get("id") for a in actions.iter("Action")]
    assert len(names) > 40, "the list of actions was not read"
    text = (DOCS / "architecture.md").read_text(encoding="utf-8")
    missing = [n for n in names if f"`{n}`" not in text]
    assert not missing, f"docs/architecture.md does not name {', '.join(missing)}"


def test_the_notes_on_settings_have_every_part():
    """A setting nobody wrote about is one nobody finds: each part of the page is
    named in bold in its notes, in the page's own words."""
    form = (PAGES / "settings-form.js").read_text(encoding="utf-8")
    cards = re.findall(r'name: "([^"]+)"', form[form.index("const PARTS"):form.index("];", form.index("const PARTS"))])
    assert len(cards) == 16, f"the parts were not read: {cards}"
    text = (DOCS / "pages/settings.md").read_text(encoding="utf-8")
    missing = [c for c in cards if f"**{c}" not in text]
    assert not missing, f"docs/pages/settings.md has nothing on {', '.join(missing)}"


def test_page_notes_nav_order_is_unique():
    orders = [_front_matter(p)[0]["nav_order"] for p in (DOCS / "pages").glob("*.md") if p.stem != "index"]
    assert len(orders) == len(set(orders)), "two page notes share a nav_order"


# ── links and images resolve ────────────────────────────────────────────

_LINK_RE = re.compile(r"\]\(([^)\s]+)\)|src=\"([^\"]+)\"")


def _local_targets(path):
    for m in _LINK_RE.finditer(path.read_text(encoding="utf-8")):
        target = m.group(1) or m.group(2)
        if re.match(r"^(https?:|mailto:|#)", target):
            continue
        yield target.split("#", 1)[0]


def _published():
    """What git TRACKS, as repo-relative paths — plus every directory above a
    tracked file, so a link to a folder resolves too. The working tree is not
    the site: docs/claude.md existed locally, resolved every link, and was
    never in the repository at all — `**/CLAUDE.md` in .gitignore swallowed it
    on a case-insensitive volume — so CI, and the published site, had a hole
    the local run could not see (11-09-2026). Falls back to the file system
    when there is no repository (a bare export)."""
    try:
        out = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True)
        files = {n for n in out.stdout.decode("utf-8").split("\0") if n}
    except (subprocess.CalledProcessError, OSError):
        return None
    dirs = set()
    for f in files:
        parts = f.split("/")
        for i in range(1, len(parts)):
            dirs.add("/".join(parts[:i]))
    return files | dirs


PUBLISHED = _published()


def _resolves(path, target):
    full = (path.parent / target).resolve()
    if PUBLISHED is None:
        return full.exists()
    try:
        rel = full.relative_to(ROOT.resolve())
    except ValueError:
        return False
    return str(rel) in PUBLISHED


@pytest.mark.parametrize("path", [README] + sorted(DOCS.rglob("*.md")), ids=lambda p: str(p.relative_to(ROOT)))
def test_every_local_link_and_image_resolves(path):
    """Against the TRACKED tree: a file that is only in the working copy is not
    on the site. Stage new docs before running the gate."""
    bad = [t for t in _local_targets(path) if t and not _resolves(path, t)]
    assert not bad, f"{path.relative_to(ROOT)}: local links to nothing git tracks {bad}"


def _heading_ids(path):
    """The ids that the site and GitHub both give a page's headings: markup out,
    lower case, a hyphen for each space, everything but words dropped, and -1,
    -2 after the ones that come again."""
    ids, seen, fenced = set(), {}, False
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("```"):
            fenced = not fenced
        m = None if fenced else re.match(r"#{1,6}\s+(.*?)\s*#*$", line)
        if not m:
            continue
        words = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", m.group(1))
        slug = re.sub(r"[^\w\- ]", "", words.lower()).replace(" ", "-")
        n = seen[slug] = seen.get(slug, -1) + 1
        ids.add(f"{slug}-{n}" if n else slug)
    return ids


def _links_to_headings(path):
    for m in _LINK_RE.finditer(path.read_text(encoding="utf-8")):
        page, _, heading = (m.group(1) or m.group(2)).partition("#")
        if heading and not re.match(r"^(https?:|mailto:)", page):
            to = (path.parent / page).resolve() if page else path
            if to.suffix == ".md" and to.exists():     # one that is not there fails above
                yield f"{page}#{heading}", heading, to


@pytest.mark.parametrize("path", [README] + sorted(DOCS.rglob("*.md")), ids=lambda p: str(p.relative_to(ROOT)))
def test_every_link_to_a_heading_finds_it(path):
    """A heading that is given a new name leaves its links opening the top of the
    page, and nothing says so."""
    bad = [link for link, heading, to in _links_to_headings(path) if heading not in _heading_ids(to)]
    assert not bad, f"{path.relative_to(ROOT)}: links to headings that are not there {bad}"


def test_the_heading_scan_is_not_vacuous():
    assert sum(1 for p in DOCS.rglob("*.md") for _ in _links_to_headings(p)) >= 50


def test_the_published_set_was_read():
    assert PUBLISHED is None or len(PUBLISHED) > 100


def test_the_link_scan_is_not_vacuous():
    assert sum(1 for _ in _local_targets(DOCS / "index.md")) >= 10


def _pictures():
    """(page, file name, alt text) for each picture of docs/screenshots that the guide or the README shows."""
    out = []
    for path in [README] + sorted(DOCS.rglob("*.md")):
        text = path.read_text(encoding="utf-8")
        found = [(m.group(2), m.group(1)) for m in re.finditer(r"!\[([^\]]*)\]\(([^)\s]+)", text)]
        for tag in re.findall(r"<img\b[^>]*>", text):
            src, alt = re.search(r'\bsrc="([^"]*)"', tag), re.search(r'\balt="([^"]*)"', tag)
            found.append((src.group(1) if src else "", alt.group(1) if alt else ""))
        out += [(path.relative_to(ROOT), Path(src).name, alt) for src, alt in found if "screenshots/" in src]
    return out


def test_every_public_screenshot_is_used_somewhere():
    used = {name for _, name, _ in _pictures()}
    shots = {p.name for p in (DOCS / "screenshots").iterdir() if not p.name.startswith(".")}
    assert shots, "no screenshots"
    assert shots <= used, f"screenshots nothing references: {sorted(shots - used)}"
    assert used <= shots, f"pictures that are not there: {sorted(used - shots)}"


def test_every_picture_says_whose_house_it_is():
    # tools/real_house takes them. Only the map of a trip and the event log
    # are made up, because both say when nobody was in. A reader who cannot see
    # them is told so too.
    pictures = _pictures()
    assert len(pictures) >= 43
    assert [p[:2] for p in pictures if len(p[2]) < 40] == []
    assert {p[1] for p in pictures if "made-up" in p[2]} == {"trips.png", "eventlog.png", "devices.png"}
    assert [p[:2] for p in pictures if p[1] not in ("trips.png", "eventlog.png", "devices.png") and "my own house" not in p[2]] == []


# Cost and Savings went in 3.113.0; Setup and Guest are one card, seen for a second as a device is paired.
_NO_PICTURE = {"index", "cost", "savings", "setup", "guest"}


def test_every_page_of_the_guide_has_its_picture():
    shown = {str(page) for page, _, _ in _pictures()}
    pages = {str(p.relative_to(ROOT)) for p in (DOCS / "pages").glob("*.md") if p.stem not in _NO_PICTURE}
    assert len(pages) >= 30
    assert pages - shown == set()
