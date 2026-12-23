#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    room_air.py
# Description: What measures a room's temperature, and what its radiators are
#              meant to be at. The pages' own rules in Python, for Home
#              Insights: floorplan-view.js airSources, and dashboards-controls.js
#              setpoint, planAt and heating. tests/lib/room_air_cases.json holds
#              the two languages to the same answers.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

import json
import math
from datetime import datetime, timedelta

from dash_util import as_bool01
from plugs_mixin import plug_answering

SILENT_S = 3 * 3600        # not heard from for longer: its last figure is not the room now
NEAR     = 0.26            # a valve's setting and its timetable are the same within this


def _num(value):
    """The value as a number, or None."""
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    return n if math.isfinite(n) else None


def _said(states, key):
    return str(states.get(key, "")).strip().lower()


def _seen(states):
    """When a device says it was last heard, as an epoch, or None."""
    try:
        return datetime.fromisoformat(str(states.get("lastSeen"))).timestamp()
    except (ValueError, OverflowError, OSError):
        return None


def _samples(states):
    """Is this device's air reading switched on? None: it has no such setting.
    A presence sensor with it off keeps a figure frozen months ago."""
    if "tempAndHumiditySampling" not in states:
        return None
    return _said(states, "tempAndHumiditySampling") not in ("false", "none", "off", "")


def _air(dev, now):
    """A sensor's air temperature now, or None. Nought degrees with nought
    humidity is the bridge's seed before the sensor first reports."""
    s = dev.states
    seen, t = _seen(s), _num(s.get("temperature"))
    if not plug_answering(dev) or (seen is not None and now - seen > SILENT_S):
        return None
    return None if t is None or (t == 0 and _num(s.get("humidity")) == 0) else t


def _live_valve(dev, now):
    """Can a radiator's own figures be believed now?"""
    s = dev.states
    if (not plug_answering(dev) or _said(s, "gatewayStatus") == "offline"
            or _said(s, "online") == "false" or _said(s, "trvStatus") == "silent"):
        return False
    seen = _num(s.get("temperatureSeenEpoch")) if "temperatureSeenEpoch" in s else _seen(s)
    return not seen or now - seen <= SILENT_S


def _valve_air(dev, now):
    """(temperature, history column) of a radiator's valve or thermostat, or None."""
    s = dev.states
    if not _live_valve(dev, now) or ("temperatureSeenEpoch" in s and not (_num(s["temperatureSeenEpoch"]) or 0) > 0):
        return None
    for key in ("temperatureInput1", "temperature"):
        t = _num(s.get(key))
        if t is not None and -50 < t < 100:
            return t, key.lower()
    return None


def thermometers(room, cfg, get, now, not_room=()):
    """What a room is judged by: [(name, [(device, degrees now, history column)],
    [its radiators])].

    A temperature sensor; else the presence sensors that sample the air; else
    the radiator's valve. Two valves in one room sit in different places and are
    never averaged: each stands for itself, by its own name. `get` gives a device
    by id, or None; `not_room` is the notRoomTemp setting."""
    def listed(key):
        return [d for d in map(get, cfg.get(key) or []) if d is not None and getattr(d, "enabled", True)]

    def airs(key, on):
        return [(d, t, "temperature") for d, t in ((d, _air(d, now)) for d in listed(key) if on(_samples(d.states)))
                if t is not None]

    valves = [d for d in listed("radiators") if d.id not in not_room]
    live = [d for d in valves if _live_valve(d, now)]
    found = airs("sensors", lambda on: on is not False) or airs("motion", lambda on: on is True)
    if found:
        return [(room, found, live)]
    own = [(d, _valve_air(d, now)) for d in valves]
    return [(room if len(valves) == 1 else d.name, [(d, *t)], [d]) for d, t in own if t]


def heating(dev):
    """Is a live radiator asking for heat?"""
    s = dev.states
    return ((_num(s.get("valve-position") or s.get("valvePosition")) or 0) > 0
            or as_bool01(s.get("hvacHeaterIsOn")) == 1
            or ("setpointHeat" in s and (_num(s.get("heatDemand")) or 0) > 0))


def week_of(dev):
    """A radiator's timetable (RAMSES ESP's timetableData): seven days, Monday
    first, each [(minute of the day, degrees)] in order. None when it has none."""
    try:
        table = json.loads(dev.states.get("timetableData") or "")
        week = [sorted((p[0], p[1]) for p in table.get(str(day)) or []
                       if isinstance(p, list) and len(p) > 1 and _num(p[1]) is not None
                       and isinstance(p[0], (int, float)) and 0 <= p[0] < 1440)
                for day in range(7)]
    except (AttributeError, TypeError, ValueError):
        return None
    return week if any(week) else None


def plan_at(week, when):
    """What a timetable wants at `when` (a datetime): its last change gone by,
    looking back a week. None without a timetable."""
    minute = when.hour * 60 + when.minute
    for back in range(8 if week else 0):
        gone = [t for m, t in week[(when - timedelta(days=back)).weekday()] if back or m <= minute]
        if gone:
            return gone[-1]
    return None


def meant_otherwise(radiators, plans, warmer):
    """Is a room warmer (or colder) than usual because its heating was asked for
    something else? Asked for less than its timetable has, a radiator explains
    either: it was turned down as the room was warm, or by hand. Asked for more,
    it explains a warm room, but never one that is cold all the same. `plans`:
    what each timetable has now, None for a radiator without one, which explains
    a warm room while it heats."""
    for dev, plan in zip(radiators, plans):
        ask = _num(dev.states.get("setpointHeat"))
        if plan is None or not ask:
            if warmer and heating(dev):
                return True
        elif ask < plan - NEAR or (warmer and ask > plan + NEAR):
            return True
    return False
