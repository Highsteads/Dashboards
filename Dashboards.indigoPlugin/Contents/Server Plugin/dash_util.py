#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    dash_util.py
# Description: Small pure helpers shared by plugin.py and its mixin modules
#              (v3.30.0), so no mixin has to reach into another for them.
# Author:      CliveS & Claude Opus 5.6
# Date:        01-01-2027
# Version:     1.4 (next_wait: a loop that keeps to its timetable)
#              1.3 (is_lock: a lock told from every other thing that switches)
#              1.2 (stills_idle_minutes: the saved stillsIdleMinutes, clamped)
#              1.1 (live_pool_size: the saved livePoolSize, clamped)

import re

# "lock" as a word or a camelCase part of a device type (zwLockType, doorLock,
# lock): never the lock inside clock or block. A lower-case compound
# (doorlock) counts only beside a lock's own states. nightcheck-view.js isLock
# is the same rule for the pages.
_LOCK_TYPE_RE     = re.compile(r"(?:^|[^A-Za-z])lock|[a-z0-9]Lock|^Lock")
_LOCK_COMPOUND_RE = re.compile(r"lock$", re.IGNORECASE)
_CLOCK_BLOCK_RE   = re.compile(r"(?:^|[^a-z])[bc]lock$", re.IGNORECASE)


def is_lock(dev):
    """True for a lock. Indigo makes one a relay, where on is locked and off is
    unlocked, so it must never be worked or drawn as a plain switch."""
    if str(getattr(dev, "subType", "") or "") == "Lock":
        return True
    kind = str(getattr(dev, "deviceTypeId", "") or "")
    if _LOCK_TYPE_RE.search(kind):
        return True
    states = getattr(dev, "states", None) or {}
    try:
        own = "lockState" in states or "jammed" in states
    except TypeError:
        own = False
    return bool(own and _LOCK_COMPOUND_RE.search(kind) and not _CLOCK_BLOCK_RE.search(kind))


def as_bool01(v):
    """A logged state value as 1 or 0. "1", "true", "on", "yes" and any
    non-zero number are 1; everything else, including junk, is 0."""
    s = str(v).strip().lower()
    if s in ("1", "true", "on", "yes"):
        return 1
    try:
        return 1 if float(s) != 0 else 0
    except (ValueError, TypeError):
        return 0


def live_pool_size(value, default, most):
    """The number of camera tiles the Cameras page may run live (3.46.0).

    `value` is the livePoolSize key from the settings store, which Settings
    and docs/configuration.md have long offered but config.js never read, so
    every install got the default whatever it had saved. A whole number from
    0 (no live tiles) to `most` is used as it is; anything above is held to
    `most`; a negative, fractional, boolean, missing or unreadable value
    falls back to `default`, because a typo in raw JSON must not switch every
    camera off. Returns (size, problem) where problem is "" or a short reason
    the caller can log.
    """
    if value is None or value == "":
        return default, ""
    # bool is an int in Python; True must not quietly mean one live tile.
    if isinstance(value, bool):
        return default, f"livePoolSize {value!r} is not a number"
    try:
        f = float(value)
    except (TypeError, ValueError):
        return default, f"livePoolSize {value!r} is not a number"
    if f != f or f in (float("inf"), float("-inf")):
        return default, f"livePoolSize {value!r} is not a number"
    if f < 0 or f != int(f):
        return default, f"livePoolSize {value!r} is not a whole number of cameras"
    n = int(f)
    if n > most:
        return most, f"livePoolSize {n} is more than {most}, so {most} are used"
    return n, ""


def stills_idle_minutes(value, default, most):
    """How often, in minutes, a camera nobody is watching still gets a
    picture taken (3.48.0), from the stillsIdleMinutes key in the settings
    store. That picture is what camera health, and the hub's "camera
    offline" warning, are judged on. A whole number from 0 (never) to `most`
    is used as it is; anything above is held to `most`; a negative,
    fractional, boolean or unreadable value falls back to `default`, because
    a typo in raw JSON must not stop the health checks. Returns
    (minutes, problem) where problem is "" or a short reason to log."""
    if value is None or value == "":
        return default, ""
    if isinstance(value, bool):
        return default, f"stillsIdleMinutes {value!r} is not a number"
    try:
        f = float(value)
    except (TypeError, ValueError):
        return default, f"stillsIdleMinutes {value!r} is not a number"
    if f != f or f in (float("inf"), float("-inf")):
        return default, f"stillsIdleMinutes {value!r} is not a number"
    if f < 0 or f != int(f):
        return default, f"stillsIdleMinutes {value!r} is not a whole number of minutes"
    n = int(f)
    if n > most:
        return most, f"stillsIdleMinutes {n} is more than {most}, so {most} is used"
    return n, ""


def next_wait(due, began, now, tick, closest, least=0.1):
    """(how long to wait, when the next pass is due) for a loop with a pass
    every `tick` seconds. `due` is when this pass was due, `began` when it
    began, `now` the time now that it is done, all by time.monotonic().

    A wait runs over, by half a second when the plugin is busy with pictures.
    A loop that waits what is left of its own pass adds that to every pass, and
    stills meant for every 2 s came every 2.45 (measured, 01-01-2027). Here it
    comes off the next wait, but no pass begins sooner than `closest` after the
    one before it. A pass that ran past the next one's time is followed by the
    next after `least`, and those it missed are not made up."""
    due = max(due + tick, began + closest, now + least)
    return due - now, due
