#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    heating_record.py
# Description: What EvoHomeControl 1.36.0 and later writes for the Heating page after every
#              heating check (heating_page.json), checked field by field before a page sees any
#              of it. An older controller writes no such file, and then the pages say what they
#              said before. A record that is no longer being written keeps only what does not
#              go out of date: the rooms a Boost warms and the dates of the summer shut-off.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.1 (since when a radiator has been asked for its setting)

import json
import math
import os

FILE_NAME    = "heating_page.json"
WORD_LETTERS = 40          # of a reason; the longest is "conservatory window and door"


def _number(value, low, high):
    """value as a float between low and high, else None. A bool is no number."""
    if isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) and low <= number <= high else None


def _zone(entry):
    """The {"id", "temp"} of one entry, or None."""
    if not isinstance(entry, dict):
        return None
    dev_id, temp = _number(entry.get("id"), 1, 2 ** 40), _number(entry.get("temp"), 0, 40)
    return None if dev_id is None or temp is None else {"id": int(dev_id), "temp": temp}


def _run(entry, now):
    """The morning, or the floor's: when it starts and ends. None once it is over."""
    zone = _zone(entry)
    if zone is None:
        return None
    begins, ends = _number(entry.get("from"), now - 86400, now + 2 * 86400), _number(entry.get("until"), now, now + 3 * 86400)
    if begins is None or ends is None or ends <= max(begins, now):
        return None
    run = {**zone, "from": begins, "until": ends, "on": entry.get("on") is True, "waits": entry.get("waits") is True}
    if entry.get("window") in ("open", "shut", "unknown"):
        run["window"] = entry["window"]
    return run


def _reason(entry, now):
    """Why one radiator has its setting, the rule that stands behind that, and, where they
    are so: a change by hand would not hold (firm), when a cancelled boost's hold ends
    (until), what the room's guest plan has for this hour (guest), and since when the
    radiator has been asked for that setting without showing it (asked, 1.36.1)."""
    zone = _zone(entry)
    if zone is None or not isinstance(entry.get("why"), str):
        return None
    out = {**zone, "why": entry["why"][:WORD_LETTERS]}
    if isinstance(entry.get("rule"), str):
        out["rule"] = entry["rule"][:WORD_LETTERS]
    if entry.get("firm") is True:
        out["firm"] = True
    until, guest = _number(entry.get("until"), now, now + 2 * 86400), _number(entry.get("guest"), 0, 40)
    asked = _number(entry.get("asked"), now - 2 * 86400, now + 60)
    if until is not None:
        out["until"] = until
    if guest is not None:
        out["guest"] = guest
    if asked is not None:
        out["asked"] = asked
    return out


def _day(value):
    """[month, day] as two whole numbers, or None."""
    if not isinstance(value, list) or len(value) != 2:
        return None
    month, day = _number(value[0], 1, 12), _number(value[1], 1, 31)
    return None if month is None or day is None else [int(month), int(day)]


def for_page(raw, now):
    """The fields for the evoHomeStatus reply out of the record `raw`, read at `now`
    (seconds since the epoch). {} for anything that is not such a record.

      checkedAt  when the heating was last checked
      reasons    [{id, why, temp, rule, firm, until, guest, asked}]: what each radiator was sent
                 then, and why (_reason)
      bothOut    the degrees taken off every timetable while everybody is out, 0 when not
      boostFor   [{id, room, temp}]: the rooms a Boost warms
      summer     {enabled, first, back, now, off, on}: its first day, the day the heating is
                 back, and the moments at which it next goes off and comes back on
      morning    {id, temp, from, until, on, waits}: a radiator's warm morning, now or next
      floor      the same for the floor heating, with its window
      floorId    the floor's thermostat, which the controller switches on and off
    """
    if not isinstance(raw, dict):
        return {}
    out = {}
    boost = []
    for entry in raw.get("boost") if isinstance(raw.get("boost"), list) else []:
        zone = _zone(entry)
        if zone:
            boost.append({**zone, "room": str(entry.get("room") or "")[:40]})
    if boost:
        out["boostFor"] = boost
    summer = raw.get("summer")
    if isinstance(summer, dict) and isinstance(summer.get("enabled"), bool):
        first, back = _day(summer.get("first")), _day(summer.get("back"))
        if first and back:
            out["summer"] = {"enabled": summer["enabled"], "first": first, "back": back}
    checked, every = _number(raw.get("at"), now - 7200, now + 60), _number(raw.get("every"), 1, 60)
    # Two checks missed, and a little: it has stopped, or been put back to an older version.
    if checked is None or every is None or now - checked > 2 * every * 60 + 300:
        return out
    out["checkedAt"] = checked
    if "summer" in out and isinstance(summer.get("now"), bool):
        out["summer"]["now"] = summer["now"]
        for turn in ("off", "on"):
            at = _number(summer.get(turn), now, now + 400 * 86400)
            if at is not None:
                out["summer"][turn] = at
    rooms = raw.get("rooms") if isinstance(raw.get("rooms"), list) else []
    out["reasons"] = [reason for reason in (_reason(entry, now) for entry in rooms) if reason]
    out["bothOut"] = _number(raw.get("bothOut"), -10, 0) or 0
    floor_id = _number(raw.get("floorId"), 1, 2 ** 40)
    if floor_id is not None:
        out["floorId"] = int(floor_id)
    for name in ("morning", "floor"):
        run = _run(raw.get(name), now)
        if run:
            out[name] = run
    return out


def read(folder, now):
    """for_page() of the controller's file in `folder`; {} when there is none to read."""
    try:
        with open(os.path.join(folder, FILE_NAME), encoding="utf-8") as stream:
            return for_page(json.load(stream), now)
    except (OSError, ValueError):
        return {}
