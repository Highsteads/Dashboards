#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    house_diary.py
# Description: The Diary on the Timeline page: the notable lines of one day's
#              event log, read from the dated file Indigo keeps. No Indigo in
#              here: plugin.py _activity_events hands in what it must ask.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.1 (3.114.0: each row says what it counts for)

import os
import re
import time
from collections import namedtuple
from datetime import datetime

# The busiest day seen so far was 3.4 MB and took a tenth of a second, a usual one
# a hundredth. The limits are for a plugin that floods the log and for a slow Mac:
# requests are answered one at a time, so while this reads nothing else is served.
LOG_BYTES    = 8 * 1024 * 1024
LOG_SECONDS  = 0.5
BLOCK        = 256 * 1024
MESSAGE_MOST = 2000      # bytes kept of one message; a row shows far fewer
ROWS_MOST    = 300
SAME_USE_S   = 30        # two plugins have told of one use of a lock 1.5 s apart at most

QUIET_SOURCES = ("Device Activity Monitor",)      # a line for every movement in the house

# "2026-12-23 18:51:04.120<tab>source<tab>message". A long message goes on in
# lines that carry no time.
_RECORD_RE   = re.compile(rb"^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d+)?)\t([^\t\n]*)\t", re.M)
_OWN_TIME_RE = re.compile(r"^\[\d\d:\d\d:\d\d(?:\.\d+)?\]\s*")
_LEVEL_RE    = re.compile(r" (?:Error|Warning)$")

_SAFETY_RE = re.compile(r"leak|flood|water detect|smoke|\balarm\b|power ?cut", re.I)
# A script reasoning aloud is not a house event: "[FLOOD-GATE ] solar 36.7 kWh
# / need 21.9 -> NOT eligible" holds the word "flood", and one evening's run put
# a dozen of those in the Diary.
_ALOUD_RE = re.compile(
    r"^\[[A-Z][A-Z0-9 _-]{2,}\]"          # [FLOOD-GATE ] / [POWERCUT ]
    r"|^(?:calculating|checking|phase \d)"  # running commentary
    r"|^(?:flood prevention|power cut min)", re.I)
# Indigo's own five lines for one restart. Only the last is a row.
_RESTART_RE = re.compile(r"^(?:re|un)?(?:load|start|stopp?)(?:ed|ing) plugin\b", re.I)

# A plugin that speaks for a lock: the word, never the lock in clock or block.
_LOCK_RE  = re.compile(r"(?<![A-Za-z])(?i:un)?[Ll]ock|[a-z](?:Un)?Lock|\bLOCK")
_CLOCK_RE = re.compile(
    r"\bclock\b|\b(?:set|setting|sets|synced|syncing|updated|updating) (?:the )?(?:lock(?:'s)? |door )?"
    r"(?:date(?: and)? )?time\b|\btime (?:was|has been|is) (?:set|synced|updated)\b", re.I)
_NODE_RE  = re.compile(r"\[Node:? (\d+)\]", re.I)
# "Door is locked", "Bolt locked": what a lock answers when it is asked, not a use
# of it. "Locked out" is the keypad after too many wrong codes.
_ANSWER_RE = re.compile(r"\bis (?:un)?locked\b|\bbolt (?:un)?locked\b|\blocked out\b", re.I)
_FAILED_RE = re.compile(r"\bjam(?:med|s)?\b|\bnot (?:lock|unlock|fully)", re.I)
_ITSELF_RE = re.compile(r"\bre-?locked\b|\blocked (?:itself|automatically)\b|\bauto(?:matically)?[ -]locked\b", re.I)

# "Main Door: Garage door is open.", "the garage door has been open for 30
# minutes", '"Left Garage Door" is now closed', "Garage door closed at 9pm".
# Never "is opening", "pulsed the relay" or a longer sentence that mentions it.
_GARAGE_RE = re.compile(
    r"^(?:[^:,]{1,80}: )?\W?(?:the )?(?:[\w'-]+ ){0,3}?garage door\W{0,2}\s"
    r"(?:(?:is|was|has been|has) (?:now |still )?(?P<state>open(?:ed)?|closed|shut|stuck)\b"
    r"|(?P<event>opened|closed|shut|stuck)(?=\s*(?:$|[.,;!]|at\b|by\b|from\b|after\b)))", re.I)

# Told of a door that was open before: a reminder, not an opening.
_STILL_RE = re.compile(r"\b(?:has been|is still) open\b|\bopen\b\W{0,3}(?:for \d|as it was before)", re.I)

Said = namedtuple("Said", "epoch clock src level msg")


def log_file(install, day):
    """The dated event log of one day, under Indigo's own folder."""
    return os.path.join(install, "Logs", f"{day:%Y-%m-%d} Events.txt")


def _time_of(stamp):
    """The time at the start of a line, or None where it is no time after all."""
    try:
        return datetime.fromisoformat(stamp.decode("ascii"))
    except ValueError:
        return None


def _source(typed):
    """Who wrote a line. The level is an ending on the name, and a line of the
    server's own carries the level alone."""
    src = _LEVEL_RE.sub("", str(typed or "").strip()).strip()
    return "Indigo Server" if src in ("", "Error", "Warning") else src


def read_day(path, wanted, most=LOG_BYTES, seconds=LOG_SECONDS, block=BLOCK, clock=time.monotonic):
    """(rows, oldest, newest, whole) of one dated log file.

    rows are the lines wanted(source, message) asks for, oldest first, in the
    shape getEventLogList gives. oldest and newest are the times of the first
    and the last line read, asked for or not. whole is False when a limit came
    before the start of the file.

    It is read from its end, a block at a time, so what a limit leaves out is
    the start of the day and never what has just happened.
    """
    blocks, sources, carry = [], {}, b""
    oldest = newest = None
    begun = clock()
    with open(path, "rb") as fh:
        end = size = fh.seek(0, os.SEEK_END)
        floor = max(0, size - most)
        while end > floor and (newest is None or clock() - begun < seconds):
            start = max(floor, end - block)
            fh.seek(start)
            data  = fh.read(end - start) + carry
            found = list(_RECORD_RE.finditer(data))
            # What stands before the first time belongs to a line further up.
            carry = data[:found[0].start()] if found else data
            rows  = []
            for i, m in enumerate(found):
                if m[2] not in sources:
                    typed = m[2].decode("utf-8", "replace").strip()
                    sources[m[2]] = (typed, _source(typed))
                typed, src = sources[m[2]]
                stop = found[i + 1].start() if i + 1 < len(found) else len(data)
                text = data[m.end():min(stop, m.end() + MESSAGE_MOST)].decode("utf-8", "replace")
                text = " ".join(text.split("\n")).strip()
                when = _time_of(m[1]) if wanted(src, _OWN_TIME_RE.sub("", text)) else None
                if when:
                    rows.append({"TimeStamp": when, "TypeStr": typed, "Message": text})
            if found:
                oldest = _time_of(found[0][1])
                newest = newest or _time_of(found[-1][1])
            blocks.append(rows)
            end = start
    return [r for rows in reversed(blocks) for r in rows], oldest, newest, end == 0


def at(when, day):
    """(epoch, "14:01") for a time: bare on the day asked for, with the weekday
    on any other. (0, "") where there is no time."""
    try:
        return time.mktime(when.timetuple()), when.strftime("%H:%M" if when.date() == day else "%a %H:%M")
    except Exception:
        return 0, ""


def said(row, day):
    """One line of the log made ready to use, or None when it says nothing."""
    msg = _OWN_TIME_RE.sub("", str(row.get("Message") or "").strip()).strip()
    if not msg:
        return None
    typed, value = str(row.get("TypeStr", "")).strip(), row.get("TypeVal")
    epoch, clock = at(row.get("TimeStamp"), day)
    level = ("error" if (value == 1 or typed.endswith("Error"))
             else "warn" if (value == 3 or typed.endswith("Warning")) else "info")
    return Said(epoch, clock, _source(typed), level, msg)


def kind(src, msg):
    """What a line is to the Diary: "lock", "garage", "safety" or "system".
    None: it is not a row. Told by what the line says, never by a name of the house."""
    if src in QUIET_SOURCES or _ALOUD_RE.search(msg):
        return None
    if src == "Application" and _RESTART_RE.match(msg):
        return "system" if msg.lower().startswith("started") else None
    if _LOCK_RE.search(src):
        return None if _CLOCK_RE.search(msg) else "lock"
    if _GARAGE_RE.match(msg):
        return "garage"
    return "safety" if _SAFETY_RE.search(msg) else None


def _done(what, msg):
    """What happened: "unlock", "lock", "relock" or "jam" at a lock, "open",
    "shut" or "stuck" at a garage door, and "still" where a line only reminds that
    the door is open. None for any other line of theirs, such as a code that was
    set or an answer to "is it locked?"."""
    if what == "garage":
        m = _GARAGE_RE.match(msg)
        word = (m["state"] or m["event"]).lower()
        if word == "open" and _STILL_RE.search(msg):
            return "still"
        return "open" if word.startswith("open") else "stuck" if word == "stuck" else "shut"
    if what != "lock" or _ANSWER_RE.search(msg):
        return None
    if _FAILED_RE.search(msg):
        return "jam"
    if _ITSELF_RE.search(msg):
        return "relock"
    low = msg.lower()
    return "unlock" if re.search(r"\bunlocked\b", low) else "lock" if re.search(r"\blocked\b", low) else None


def _which(msg, locks):
    """(the lock's name, its address), as far as the line tells: a device's name
    at its start, or the number of a node."""
    for name in sorted(locks, key=len, reverse=True):
        if msg.startswith(name + ":"):
            return name, locks[name]
    node = _NODE_RE.search(msg)
    return "", node[1] if node else ""


def _one_use(use, line, done, what, address):
    """Is this line another plugin's word for a use already told? One line from
    each plugin at most, so two uses close together stay two."""
    if use["done"] != done or use["what"] != what or line.epoch - use["lines"][0][0].epoch > SAME_USE_S:
        return False
    for other, _, theirs in use["lines"]:
        if other.src == line.src:
            # One plugin repeats itself only as a warning beside the plain line.
            if other.msg != line.msg or other.level == line.level:
                return False
        elif what == "garage" or (address and theirs and address != theirs):
            return False
    return True


def entries(rows, day, shown, doors=lambda: ((), {}), most=ROWS_MOST):
    """(the Diary's rows, whether the list was cut), newest first.

    rows are log lines, oldest first; shown(message, lock) is the text a page
    may see. doors() is asked when the log speaks of a door: the names of the
    plugins that have a garage door, whose word alone is then taken for one, and
    the locks by name with their addresses.

    Each use of a lock, and each time a garage door opens, shuts or sticks, is
    a row at its own time. Any other line is joined with those of exactly the
    same words, so that the words on a row always belong to the time on it.

    `done` on a row is what it counts for (see _done), and "none" where it is no
    use of a door: the page counts by that and never by the words (3.114.0).
    """
    uses, joined, owners, locks = [], {}, None, {}

    def join(key, n, line, what):
        old = joined.get(key)
        joined[key] = (n, line, what, old[3] + 1 if old else 1)

    for n, row in enumerate(rows):
        line = said(row, day)
        what = line and kind(line.src, line.msg)
        if not what:
            continue
        if what in ("lock", "garage") and owners is None:
            owners, locks = doors()
        if what == "garage" and owners and line.src not in owners:
            continue
        done = _done(what, line.msg)
        if done is None:
            join((line.src, what, line.msg), n, line, what)
            continue
        name, address = _which(line.msg, locks) if what == "lock" else ("", "")
        use = next((u for u in reversed(uses[-20:]) if _one_use(u, line, done, what, address)), None)
        if use is None:
            use = {"done": done, "what": what, "lines": [], "n": n}
            uses.append(use)
        use["lines"].append((line, name, address))
        # The line that names its door is the one to show, and a warning before a plain one.
        if max(use["lines"], key=lambda x: (bool(x[1]), x[0].level != "info"))[0] is line:
            use["n"] = n
            use["show"] = line
    for use in uses:
        line = use["show"]
        join((line.src, use["what"], line.msg, line.epoch // 60), use["n"], line, use["what"])

    newest_first = sorted(joined.values(), key=lambda j: -j[0])
    out = []
    for _, line, what, count in newest_first[:most]:
        done = _done(what, line.msg)
        cat = "lock" if what == "garage" else what
        out.append({"time": line.clock, "epoch": line.epoch, "src": line.src, "level": line.level,
                    "msg": shown(line.msg, cat == "lock"), "cat": cat, "count": count,
                    "done": {None: "none", "still": "none"}.get(done, done)})
    return out, len(newest_first) > most
