#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_test_index.py
# Description: tests/README.md lists every test file (v3.25.0). It had fallen
#              33 files behind while docs/architecture.md said it listed them
#              all. Fix a failure with: python3 tools/gen_test_index.py
# Author:      CliveS & Claude Opus 5.5
# Date:        23-12-2026
# Version:     1.1
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_the_index_is_current():
    r = subprocess.run([sys.executable, str(ROOT / "tools/gen_test_index.py"), "--check"])
    assert r.returncode == 0, "tests/README.md is out of date — run: python3 tools/gen_test_index.py"


def test_no_unfinished_merge_is_left():
    """Three merges had left their marks in tests/README.md, after the table, where the check above does not look."""
    kinds, skip = {".md", ".py", ".js", ".mjs", ".html", ".css", ".json", ".yml", ".xml", ".svg"}, {".git", "Packages", "node_modules", "__pycache__"}
    marks = re.compile(r"^(<{7} |={7}$|>{7} )", re.M)
    left = [str(p.relative_to(ROOT)) for p in ROOT.rglob("*")
            if p.suffix in kinds and p.is_file() and not skip & set(p.relative_to(ROOT).parts)
            and marks.search(p.read_text(encoding="utf-8", errors="replace"))]
    assert not left, f"the marks of an unfinished merge are left in {left}"
