#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    event_log.py
# Description: The Event log page: today's log a page at a time, newest first,
#              read from the dated file Indigo keeps. No Indigo in here:
#              plugin.py handleEventLog hands in the file and the mask.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     1.0 (3.117.0)

import os
import time
from datetime import datetime, timedelta

import house_diary

ROWS_MOST     = 150                  # lines in one reply
BLOCK         = 256 * 1024
SECONDS       = 0.4                  # requests are answered one at a time, so a long look stops and is asked for again
TALLY_BYTES   = 4 * 1024 * 1024      # counted in one go; the rest of a flooded day waits for the next
MESSAGE_MOST  = 2000                 # letters shown of one line
MESSAGE_READ  = 4 * MESSAGE_MOST     # bytes masked before it is cut, so that no login loses the end it is known by
LINE_MOST     = 1024 * 1024          # of a line longer than this only the start is kept
SETTLE_S      = 1.0                  # a line written less than this ago may have more to come
SOURCES_MOST  = 200
WORDS_MOST    = 8


def _level(typed):
    """"error", "warning" or "", from the ending on a source's name."""
    last = typed.rsplit(" ", 1)[-1]
    return last.lower() if last in ("Error", "Warning") else ""


def whole_end(fh):
    """Where the last finished line of the file ends. One written this very
    moment is left for the next question: a long message is several lines, and
    they need not all be there yet."""
    end = _last_break(fh, fh.seek(0, os.SEEK_END))
    if SETTLE_S and end and abs(time.time() - os.fstat(fh.fileno()).st_mtime) < SETTLE_S:
        start = max(0, end - 65536)
        fh.seek(start)
        found = [m.start() for m in house_diary._RECORD_RE.finditer(fh.read(end - start))]
        if found and start + found[-1] > 0:
            return start + found[-1]
    return end


def _last_break(fh, end):
    """Just after the last line break before `end`; 0 without one."""
    while end > 0:
        start = max(0, end - 4096)
        fh.seek(start)
        at = fh.read(end - start).rfind(b"\n")
        if at >= 0:
            return start + at + 1
        end = start
    return 0


def tally(path, kept=None, most=TALLY_BYTES):
    """What the day adds up to, counted on from `kept`, the answer of last time:
    {path, end, lines, errors, warnings, sources, last, whole}. `last` is the
    newest error or warning, as (time, source, level). Counted afresh when the
    file is another one or has become shorter."""
    with open(path, "rb") as fh:
        end = whole_end(fh)
        if not kept or kept["path"] != path or kept["end"] > end:
            kept = {"path": path, "end": 0, "lines": 0, "errors": 0, "warnings": 0, "sources": {}, "last": None}
        begin = kept["end"]
        stop  = min(end, begin + most)
        fh.seek(begin)
        data = fh.read(stop - begin)
    if stop < end:                                   # to the end of a line
        cut = data.rfind(b"\n") + 1
        data, stop = (data[:cut], begin + cut) if cut else (data, stop)
    out = dict(kept, end=stop, sources=dict(kept["sources"]), whole=stop >= end)
    for m in house_diary._RECORD_RE.finditer(data):
        typed = m[2].decode("utf-8", "replace").strip()
        src, level = house_diary._source(typed), _level(typed)
        out["lines"] += 1
        if src in out["sources"] or len(out["sources"]) < SOURCES_MOST:
            out["sources"][src] = out["sources"].get(src, 0) + 1
        if level:
            out[level + "s"] += 1
            out["last"] = (m[1][11:19].decode("ascii"), src, level)
    return out


def rows(path, shown, low=0, high=None, words="", hide=(), bad=False,
         most=ROWS_MOST, seconds=SECONDS, block=BLOCK, clock=time.monotonic):
    """(lines, oldest, more) between two places in the file, newest first.

    A line is {at, time, source, level, text}, `at` being where it starts.
    shown(text, source) is the line as a page may show it, and it is that which
    a search looks in, so that nobody can feel for a door code by searching.
    `hide` is the sources left out, but never their errors and warnings.
    `oldest` is where to go on from, with more=True while there is more to see.
    """
    want  = str(words or "").lower().split()[:WORDS_MOST]
    hide  = set(hide or ())
    out   = []
    begun = clock()
    with open(path, "rb") as fh:
        end   = whole_end(fh)
        high  = end if high is None else max(0, min(high, end))
        low   = max(0, min(low, high))
        carry, at = b"", high                        # what is read and not yet given out ends at `at`
        start = high
        while start > low:
            if at < high and clock() - begun >= seconds:      # never before one line has been got past
                return out, at, True
            stop, start = start, max(low, start - block)
            fh.seek(start)
            data  = fh.read(stop - start) + carry
            found = list(house_diary._RECORD_RE.finditer(data))
            if start > 0 and found and found[0].start() == 0:
                # Is this the start of a line, or the middle of one that looks like it?
                fh.seek(start - 1)
                if fh.read(1) != b"\n":
                    found = found[1:]
            for i in range(len(found) - 1, -1, -1):
                m     = found[i]
                typed = m[2].decode("utf-8", "replace").strip()
                src, level = house_diary._source(typed), _level(typed)
                close = found[i + 1].start() if i + 1 < len(found) else len(data)
                place = start + m.start()
                if (src not in hide or level) and (level or not bad):
                    text = data[m.end():min(close, m.end() + MESSAGE_READ)].decode("utf-8", "replace").rstrip("\ufffd")
                    text = house_diary._OWN_TIME_RE.sub("", text.strip())
                    if _has(want, src, text):
                        text = _cut(shown(text, src))
                        if _has(want, src, text):
                            if len(out) >= most:
                                return out, at, True
                            out.append({"at": place, "time": m[1][11:19].decode("ascii"),
                                        "source": src, "level": level, "text": text})
                at = place
            carry = data[:found[0].start()] if found else data
            if len(carry) > LINE_MOST:
                carry = b""
    return out, low, False


def _cut(text):
    """No longer than a page shows, and cut between two words where it can be."""
    if len(text) <= MESSAGE_MOST:
        return text
    head = text[:MESSAGE_MOST]
    return (head.rsplit(None, 1)[0] if " " in head[MESSAGE_MOST // 2:] else head).rstrip() + " \u2026"


def _has(want, src, text):
    """Every word asked for is in the line or in the name of who wrote it."""
    if not want:
        return True
    hay = (src + " " + text).lower()
    return all(w in hay for w in want)


def reply(path, day, asked, shown, kept=None):
    """(what the page is sent, the count to keep) for one question:
    {day, from} for what is new since `from`, {day, before} for what is older,
    neither for the newest. {words, hide, bad} choose the lines."""
    choose = {"words": asked.get("words") or "", "bad": asked.get("bad") is True,
              "hide": [str(s) for s in asked.get("hide") or []][:SOURCES_MOST] if isinstance(asked.get("hide"), list) else []}
    try:
        count = tally(path, kept)
    except FileNotFoundError:
        # Soon after midnight nothing has been said yet. With no file of the days before either, the log is somewhere else.
        before_ = [datetime.strptime(day, "%Y-%m-%d") - timedelta(days=n) for n in (1, 2)]
        if not any(os.path.exists(path.replace(day, f"{d:%Y-%m-%d}")) for d in before_):
            raise
        return {"ok": True, "day": day, "fresh": True, "rows": [], "end": 0, "oldest": 0, "more": False,
                "lines": 0, "errors": 0, "warnings": 0, "sources": {}, "last": None, "whole": True}, None
    same   = asked.get("day") == day
    since  = _place(asked.get("from")) if same else None
    before = _place(asked.get("before")) if same else None
    with open(path, "rb") as fh:
        end = whole_end(fh)
    if since is not None and since > end:            # the file was begun again
        since = None
    if before is not None:
        lines, oldest, more = rows(path, shown, high=before, **choose)
        fresh = False
    else:
        lines, oldest, more = rows(path, shown, low=since or 0, high=end, **choose)
        fresh = since is None
        if since is not None and more:               # too much came at once to add on: the newest, afresh
            fresh = True
    out = {"ok": True, "day": day, "fresh": fresh, "rows": lines, "end": end, "oldest": oldest, "more": more,
           "lines": count["lines"], "errors": count["errors"], "warnings": count["warnings"],
           "sources": count["sources"], "whole": count["whole"],
           "last": dict(zip(("time", "source", "level"), count["last"])) if count["last"] else None}
    return out, count


def _place(value):
    """A place in the file, or None for anything that is not one."""
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else None
