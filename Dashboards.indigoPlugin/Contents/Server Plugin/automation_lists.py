#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    automation_lists.py
# Description: The Automation page (3.102.0): every variable, schedule and trigger,
#              each said in plain words, read only. The words come from the
#              fields Indigo's object model gives; where it does not give a
#              detail (the days a schedule runs on, a countdown's length, a
#              trigger's conditions) the words say less rather than guess.
#              Objects marked not to show in remote clients are left out.
# Author:      CliveS & Claude Opus 5.5; Claude Opus 5.6 (1.4)
# Date:        25-12-2026
# Version:     1.4 (3.115.0: a next run is also sent as a moment, for the hour that comes twice,
#              and a schedule for one date sends that date)
#              1.3 (review 16-12-2026: a repeating timer with no chosen days says so plainly;
#              device and variable names looked up once a call; a state said in words; a bad
#              trigger row skipped; a bad id refused; a switch Indigo did not make is logged;
#              only Indigo's own schedules refused as its own; names passed through a filter)
#              1.2 (3.103.0: control() runs a schedule or trigger, or switches it on or off)
#              1.1 (the review: untimed schedules, a repeating timer on any days, midnight,
#              missing devices, acronyms, an Events.xml cache, a bad row skipped)

import os
import time
import xml.etree.ElementTree as ET
from datetime import datetime

from dash_secrets import is_secret_name

VALUE_MAX = 400          # a variable's value is cut here, and the page says so

_MONTHS = ["January", "February", "March", "April", "May", "June", "July",
           "August", "September", "October", "November", "December"]


def _real_time(t):
    """Indigo reads an unset time as datetime(1, 1, 1), not None
    (measured): treat any year-1 value as no time at all."""
    return t if isinstance(t, datetime) and t.year > 1 else None


def _enum_name(v):
    """indigo.kStateChange.BecomesEqual -> 'BecomesEqual'; a plain string as it is."""
    s = str(v if v is not None else "")
    return s.rsplit(".", 1)[-1]


def clock_words(t):
    """A datetime's time as a person says it: 9am, 9:05pm, midnight, noon."""
    if t is None:
        return ""
    h, m = t.hour, t.minute
    if h == 0 and m == 0:
        return "midnight"
    if h == 12 and m == 0:
        return "noon"
    hh = h % 12 or 12
    return f"{hh}{':%02d' % m if m else ''}{'am' if h < 12 else 'pm'}"


def date_words(d):
    """1 June 2025."""
    if d is None:
        return ""
    return f"{d.day} {_MONTHS[d.month - 1]} {d.year}"


def _minutes_words(seconds):
    n = int(round(abs(seconds) / 60.0))
    if n % 60 == 0 and n >= 60:
        h = n // 60
        return f"{h} hour" + ("" if h == 1 else "s")
    return f"{n} minute" + ("" if n == 1 else "s")


def schedule_when(dateType, timeType, absoluteTime=None, absoluteDate=None,
                  sunDelta=0, randomizeBy=0):
    """When a schedule runs, in words, from the fields Indigo gives."""
    dt, tt = _enum_name(dateType), _enum_name(timeType)
    absoluteTime, absoluteDate = _real_time(absoluteTime), _real_time(absoluteDate)
    if dt == "EveryDay":
        day = "Every day"
    elif dt == "DaysOfWeek":
        day = "On chosen days of the week"
    elif dt in ("DaysOfMonth", "DaysOfMonthInterval"):
        day = "On chosen days of the month"
    elif dt == "Absolute":
        day = f"Once, on {date_words(absoluteDate)}" if absoluteDate else "Once"
    else:
        day = "On its own timetable"
    if tt == "Absolute":
        at = f"at {clock_words(absoluteTime)}" if absoluteTime else ""
    elif tt in ("Sunrise", "Sunset"):
        sun = tt.lower()
        try:
            delta = int(sunDelta or 0)
        except (TypeError, ValueError):
            delta = 0
        if round(abs(delta) / 60.0) == 0:
            at = f"at {sun}"
        else:
            at = f"{_minutes_words(delta)} {'before' if delta < 0 else 'after'} {sun}"
    elif tt == "Countdown":
        at = "on a repeating timer"
    else:
        at = ""
    if tt == "Countdown":
        # A repeating timer runs whatever the date type; only chosen days add
        # anything. No date type (None is a documented value) adds nothing.
        chosen = dt in ("DaysOfWeek", "DaysOfMonth", "DaysOfMonthInterval")
        words = "On a repeating timer" + (", " + day[0].lower() + day[1:] if chosen else "")
    else:
        words = day + (" " + at if at else "")
    try:
        if int(randomizeBy or 0) > 0:
            # Indigo's documents say minutes; the live value suggests seconds.
            # Say it is random without a figure rather than state a wrong one.
            words += ", at a slightly random time"
    except (TypeError, ValueError):
        pass
    return words + "."


_STATE_CHANGE = {
    "Changes":            "changes",
    "BecomesTrue":        "becomes true",
    "BecomesFalse":       "becomes false",
    "BecomesEqual":       "becomes {v}",
    "BecomesNotEqual":    "stops being {v}",
    "BecomesGreaterThan": "goes above {v}",
    "BecomesLessThan":    "goes below {v}",
}


def change_words(change_type, value, on_off=False):
    kind = _enum_name(change_type)
    if on_off and kind == "BecomesTrue":
        return "turns on"
    if on_off and kind == "BecomesFalse":
        return "turns off"
    if on_off and kind == "Changes":
        return "turns on or off"
    pat = _STATE_CHANGE.get(kind)
    if pat is None:
        return f"changes ({kind})" if kind else "changes"
    return pat.format(v=f'"{value}"' if value not in (None, "") else "a value")


def _split_words(name):
    """'invalidLimit' -> 'invalid limit'; 'DeviceStateChangeTrigger' -> 'device state change';
    'URLChanged' -> 'url changed' (a run of capitals stays one word)."""
    t = str(name or "").replace("_", " ")
    out = []
    for i, ch in enumerate(t):
        prev = t[i - 1] if i else ""
        nxt = t[i + 1] if i + 1 < len(t) else ""
        if ch.isupper() and prev and prev != " " and (prev.islower() or prev.isdigit() or (nxt and nxt.islower())):
            out.append(" ")
        out.append(ch.lower())
    s = " ".join("".join(out).split())
    return s[:-len(" trigger")] if s.endswith(" trigger") else s


_EVENT_CACHE = {}   # Events.xml path -> (mtime, {event id: name}), across calls


def _event_names(path):
    try:
        mtime = os.path.getmtime(path)
    except OSError:
        return {}
    hit = _EVENT_CACHE.get(path)
    if hit and hit[0] == mtime:
        return hit[1]
    names = {}
    try:
        for ev in ET.parse(path).getroot().iter("Event"):
            if ev.get("id"):
                names[ev.get("id")] = (ev.findtext("Name") or "").strip()
    except Exception:
        names = {}
    _EVENT_CACHE[path] = (mtime, names)
    return names


class Namer:
    """Names of devices, variables, plugins and plugin events, looked up once
    a call. `indigo` is the module (a stub in the tests). Device and variable
    names are kept for the call (review 16-12-2026): the page asks for the
    lists every 30 seconds, and fifty triggers on one device were fifty
    lookups on the plugin's one handler thread. build_lists hands over the
    variable names it has just read, so those cost nothing."""

    def __init__(self, indigo):
        self.indigo = indigo
        self._plugins = {}
        self._devices = {}
        self._variables = {}

    def device(self, dev_id):
        """The device's name, or None when it is not in the house."""
        try:
            key = int(dev_id)
        except Exception:
            return None
        if key not in self._devices:
            try:
                self._devices[key] = self.indigo.devices[key].name
            except Exception:
                self._devices[key] = None
        return self._devices[key]

    def variable(self, var_id):
        """The variable's name, or None when it is not in the house."""
        try:
            key = int(var_id)
        except Exception:
            return None
        if key not in self._variables:
            try:
                self._variables[key] = self.indigo.variables[key].name
            except Exception:
                self._variables[key] = None
        return self._variables[key]

    def know_variable(self, var_id, name):
        """A variable name already read, kept so a trigger on it needs no lookup."""
        try:
            self._variables[int(var_id)] = name
        except Exception:
            pass

    def _plugin(self, plugin_id):
        if plugin_id not in self._plugins:
            try:
                self._plugins[plugin_id] = self.indigo.server.getPlugin(plugin_id)
            except Exception:
                self._plugins[plugin_id] = None
        return self._plugins[plugin_id]

    def plugin(self, plugin_id):
        p = self._plugin(plugin_id)
        return (getattr(p, "pluginDisplayName", "") or "") or plugin_id

    def event(self, plugin_id, type_id):
        """The event's own name from the plugin's Events.xml, else its id in words."""
        name = ""
        try:
            folder = getattr(self._plugin(plugin_id), "pluginFolderPath", "") or ""
            if folder:
                name = _event_names(os.path.join(folder, "Contents", "Server Plugin", "Events.xml")).get(type_id, "")
        except Exception:
            name = ""
        return name or _split_words(type_id)


def trigger_when(tr, namer):
    """When a trigger fires, in words."""
    kind = type(tr).__name__
    if kind == "DeviceStateChangeTrigger":
        # The documents allow an indigo.kStateSelector here; a server may give the name.
        raw = _enum_name(getattr(tr, "stateSelector", "")) or "state"
        on_off = raw.lower() in ("onoffstate", "onstate")
        # Said in words ("battery level", not "batteryLevel"), and an indexed
        # selector (one of several inputs or outputs) says which one: the
        # index is 0-based in Indigo's documents, so input 0 is the first.
        state = _split_words(raw) or "state"
        idx = getattr(tr, "stateSelectorIndex", None)
        if (raw.endswith(("Input", "Output")) or raw == "Zone") and isinstance(idx, int) \
                and not isinstance(idx, bool) and idx >= 0:
            state += f" {idx + 1}"
        what = change_words(getattr(tr, "stateChangeType", ""), getattr(tr, "stateValue", ""), on_off)
        dev = namer.device(getattr(tr, "deviceId", 0))
        if dev is None:
            return f"When a device that is no longer in the house {what}." if on_off \
                else f"When the {state} of a device that is no longer in the house {what}."
        return f"When {dev} {what}." if on_off else f"When {dev}'s {state} {what}."
    if kind == "VariableValueChangeTrigger":
        var = namer.variable(getattr(tr, "variableId", 0))
        what = change_words(getattr(tr, "variableChangeType", ""), getattr(tr, "variableValue", ""))
        if var is None:
            return f"When a variable that is no longer in the house {what}."
        return f"When the variable {var} {what}."
    if kind == "ServerStartupTrigger":
        return "When the server starts."
    if kind == "PluginEventTrigger":
        pid = getattr(tr, "pluginId", "") or ""
        ev = namer.event(pid, getattr(tr, "pluginTypeId", "") or "")
        plugin = namer.plugin(pid)
        if ev.lower().startswith(plugin.lower() + ":"):
            ev = ev[len(plugin) + 1:].strip()   # "Device Activity Monitor: Group Changed"
        return f"When {plugin} reports: {ev}."
    words = _split_words(kind) or "an event"
    return f"On {words}."


def _folders(collection):
    try:
        return {f.id: f.name for f in collection.folders}
    except Exception:
        return {}


def _iso(t):
    t = _real_time(t)
    return t.isoformat(timespec="seconds") if t else None


def _moment(t, now=None):
    """The same time as seconds since 1970, or None. A bare time of the hour that
    comes twice when the clocks go back is the first of the two; once that has
    gone, it is the second."""
    t = _real_time(t)
    if t is None:
        return None
    now = time.time() if now is None else now
    at = t.timestamp()
    later = t.replace(fold=1).timestamp()
    return int(later if at < now - 60 <= later else at)


def _once(s):
    """When a schedule for one date runs: "2026-06-06T13:00", or the date alone
    when it goes by the sun. None for any other schedule."""
    day, how = _real_time(getattr(s, "absoluteDate", None)), _enum_name(getattr(s, "timeType", None))
    if _enum_name(getattr(s, "dateType", None)) != "Absolute" or day is None or how == "Countdown":
        return None
    at = _real_time(getattr(s, "absoluteTime", None)) if how == "Absolute" else None
    return f"{day:%Y-%m-%d}" + (f"T{at:%H:%M}" if at else "")


def build_lists(indigo, name_of=None):
    """Everything the Lists page shows. Reads only. name_of, when given,
    rewrites each trigger's name as the browser may see it (plugin.py passes
    the door-code scrub, review 16-12-2026)."""
    namer = Namer(indigo)
    out = {"variables": [], "schedules": [], "triggers": [], "hidden": 0, "unread": 0}

    vf = _folders(indigo.variables)
    for v in indigo.variables:
        try:
            if not getattr(v, "remoteDisplay", True):
                out["hidden"] += 1
                continue
            val = str(v.value if v.value is not None else "")
            if val and is_secret_name(v.name):
                val = "not shown here"              # as a reading of that name is not (3.109.1)
        except Exception:
            out["unread"] += 1
            continue
        namer.know_variable(v.id, v.name)
        out["variables"].append({
            "id": v.id, "name": v.name, "folder": vf.get(v.folderId, ""),
            "value": val[:VALUE_MAX], "cut": len(val) > VALUE_MAX,
            "readOnly": bool(getattr(v, "readOnly", False)),
            "description": getattr(v, "description", "") or "",
        })

    sf = _folders(indigo.schedules)
    for s in indigo.schedules:
        try:
            if _indigo_own(s):
                continue
            if not getattr(s, "remoteDisplay", True):
                out["hidden"] += 1
                continue
            row = {
                "id": s.id, "name": s.name, "folder": sf.get(s.folderId, ""),
                "enabled": bool(s.enabled),
                "autoDelete": bool(getattr(s, "autoDelete", False)),
                "when": schedule_when(getattr(s, "dateType", None), getattr(s, "timeType", None),
                                      getattr(s, "absoluteTime", None), getattr(s, "absoluteDate", None),
                                      getattr(s, "sunDelta", 0), getattr(s, "randomizeBy", 0)),
                "once": _once(s),
                "description": getattr(s, "description", "") or "",
            }
        except Exception:
            out["unread"] += 1
            continue
        try:
            row["next"], row["nextAt"] = _iso(s.nextExecution), _moment(s.nextExecution)
        except Exception:
            row["next"] = row["nextAt"] = None   # Indigo's own example guards this read
        out["schedules"].append(row)

    tf = _folders(indigo.triggers)
    for tr in indigo.triggers:
        try:
            if not getattr(tr, "remoteDisplay", True):
                out["hidden"] += 1
                continue
            try:
                when = trigger_when(tr, namer)
            except Exception:
                when = "On an event this page cannot put into words."
            name = tr.name
            if name_of is not None:
                name = name_of(name)
            row = {
                "id": tr.id, "name": name, "folder": tf.get(tr.folderId, ""),
                "enabled": bool(tr.enabled), "when": when,
                "description": getattr(tr, "description", "") or "",
            }
        except Exception:
            # One unreadable trigger is counted, as a variable or schedule is,
            # and never costs the whole page (review 16-12-2026).
            out["unread"] += 1
            continue
        out["triggers"].append(row)

    for k in ("variables", "schedules", "triggers"):
        out[k].sort(key=lambda r: (r["folder"].lower(), r["name"].lower()))
    return out


def _indigo_own(obj):
    """Indigo's own sunrise and sunset schedules (_internal_sunrise_ and
    _internal_sunset_) belong to the server, not the house: never listed,
    never run or switched from the page (3.103.0)."""
    return str(getattr(obj, "name", "") or "").startswith("_internal_")


# ── The buttons (3.103.0) ──────────────────────────────────────────────────
KIND_WORDS = {"schedule": "schedule", "trigger": "trigger"}
OPS = ("run", "on", "off")


def _whole_id(ident):
    """An object id as Indigo gives it: a whole number that is not a bool, or
    a string of digits. Anything else, infinity and 1.9 included, is None
    (review 16-12-2026: int(inf) raised OverflowError past the guard)."""
    if isinstance(ident, bool):
        return None
    if isinstance(ident, int):
        return ident if ident > 0 else None
    if isinstance(ident, str) and ident.strip().isdigit() and len(ident.strip()) <= 12:
        n = int(ident.strip())
        return n if n > 0 else None
    return None


OP_WORDS = {"run": "run", "on": "switch on", "off": "switch off"}


def control(indigo, kind, ident, op, name_of=None):
    """Run a schedule or trigger, or switch it on or off.

    Returns (reply, log_line): reply is the JSON answer for the page, and
    log_line the event-log sentence for a change (None when nothing changed).
    A switch Indigo did not make gives a log line too, with ok False in the
    reply, so the caller logs it as a warning. name_of, when given, is the
    name filter build_lists used, so the log line never carries a door code.
    Only what the Automation page lists can be touched: an object set not to
    show in remote clients, or one of Indigo's own schedules, is refused, as
    the page never offers it. Running keeps its conditions, as Indigo's
    Execute Conditional Actions does, so a run whose conditions are not met
    does nothing, which the page says may happen."""
    if kind not in KIND_WORDS:
        return {"ok": False, "error": "only a schedule or a trigger can be run or switched"}, None
    if op not in OPS:
        return {"ok": False, "error": "unknown request"}, None
    ident = _whole_id(ident)
    if ident is None:
        return {"ok": False, "error": "no such " + kind}, None
    coll = indigo.schedules if kind == "schedule" else indigo.triggers
    ns = indigo.schedule if kind == "schedule" else indigo.trigger
    if ident not in coll:
        return {"ok": False, "gone": True,
                "error": "That " + kind + " is no longer in the house."}, None
    obj = coll[ident]
    if kind == "schedule" and _indigo_own(obj):
        return {"ok": False, "error": "That schedule is one of Indigo's own, so the page leaves it alone."}, None
    if not getattr(obj, "remoteDisplay", True):
        return {"ok": False, "error": "That " + kind + " is set not to show in remote clients."}, None
    name = obj.name
    if name_of is not None:
        name = name_of(name)
    if op == "run":
        ns.execute(ident)
        line = "ran the " + kind + " '" + name + "'"
        return {"ok": True, "enabled": bool(obj.enabled), "id": ident}, line
    want = op == "on"
    if bool(obj.enabled) == want:
        return {"ok": True, "enabled": want, "id": ident, "unchanged": True}, None
    ns.enable(ident, value=want)
    now = bool(coll[ident].enabled)
    if now != want:
        return {"ok": False, "enabled": now, "id": ident,
                "error": "Indigo did not switch it " + op + "."}, \
            "asked Indigo to switch the " + kind + " '" + name + "' " + op + ", but it is still " + \
            ("on" if now else "off")
    line = "switched the " + kind + " '" + name + "' " + op
    return {"ok": True, "enabled": now, "id": ident}, line

