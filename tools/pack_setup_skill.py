#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    pack_setup_skill.py
# Description: Packs skills/dashboards-setup into docs/dashboards-setup.zip, which
#              the guide hands out. Run it after any change to the skill: a test
#              fails while the two differ. The same files always make the same zip.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     1.0
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKILL, OUT = ROOT / "skills" / "dashboards-setup", ROOT / "docs" / "dashboards-setup.zip"


def files():
    return {"dashboards-setup/" + p.relative_to(SKILL).as_posix(): p.read_bytes() for p in sorted(SKILL.rglob("*"))
            if p.is_file() and "__pycache__" not in p.parts and p.name != ".DS_Store"}


def packed():
    with zipfile.ZipFile(OUT) as z:
        return {n: z.read(n) for n in z.namelist()}


if __name__ == "__main__":
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files().items():
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.external_attr = (0o755 if name.endswith("/run") else 0o644) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data)
    sys.stdout.write(f"{OUT.name}: {len(files())} files, {OUT.stat().st_size // 1024} KB\n")
