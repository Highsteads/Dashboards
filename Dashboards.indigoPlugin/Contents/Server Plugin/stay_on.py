#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    stay_on.py
# Description: The things that must stay on: a fridge, the computer the server
#              runs on, network storage, a router. The pages give them no
#              switch, so none of them is one tap from off (3.110.0). The
#              device says so itself, by the words below, unless the user has
#              ticked or unticked it in Settings. And the watts above which a
#              thing counts as running (3.113.0). Pure functions, no Indigo.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.1

import re

from device_cost import _device_id

# What the name of a plug says is plugged into it: whole words, in lower case.
# Add one only when it can hardly mean anything else. A thing taken by mistake
# has no switch on the pages until somebody unticks it, while a thing that is
# missed keeps the switch it always had and can be ticked.
WORDS = (
    # cold food
    "fridge", "fridges", "freezer", "freezers", "refrigerator",
    # the computer the server runs on, and others that do not like the plug pulled
    "server", "servers", "mac mini", "macmini", "mac studio", "mac pro", "imac", "i mac", "raspberry pi",
    # network storage
    "nas", "synology", "qnap", "diskstation", "disk station",
    # network gear
    "network", "router", "modem", "broadband", "internet", "ethernet", "gateway", "access point",
    "mesh", "range extender", "wifi extender", "wi fi extender", "repeater", "repeaters", "coordinator",
    "hue bridge",
)

# With one of these the name is about the thing, not the power to it: the
# alarm on a freezer, the door of the fridge.
ABOUT_IT = ("door", "doors", "alarm", "alarms", "alert", "alerts", "warning", "reminder", "status", "timer")

# The same words meaning something else: a room named after what stands in it,
# a radio, a printer, the switch for the visitors' network, a tool.
_ELSE = re.compile(
    r"\b(?:(?:server|network|router|fridge|freezer) (?:room|cupboard|cabinet|closet)"
    r"|network (?:printer|radio|player|speaker)|internet radio|guest network|router table)\b")

# A clamp round a wire measures whatever is on that wire, often the whole
# house, and not one thing that must stay on.
CIRCUIT_METERS = ("shellyEM",)

CHOICES_MAX = 1000


def _plain(name):
    """The words of a name in lower case, one space between: "NASPlug 2" is
    "nas plug 2" and "Fridge-Freezer" is "fridge freezer"."""
    return " ".join(re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+", str(name or ""))).lower()


def name_says_so(name):
    """True when a plug's name says that what is on it must stay on."""
    text = f" {_ELSE.sub(' ', _plain(name))} "
    if any(f" {w} " in text for w in ABOUT_IT):
        return False
    return any(f" {w} " in text for w in WORDS)


def is_power_strip(name):
    """A power strip is no light, though "strip" is one of the light words."""
    return " power strip " in f" {_plain(name)} "


def plug_says_so(name, type_id="", light=False):
    """The same for a relay device: never a light, and always a repeater, which
    its kind of device can say as well as its name."""
    if light and not is_power_strip(name):
        return False
    return "repeater" in str(type_id or "").lower() or name_says_so(name)


def clean_choices(raw):
    """({"<device id>": True or False} or None, error) for a Settings save:
    what the user has said about a device, whatever it says of itself. None
    with no error means nothing has been said, which removes the setting."""
    if raw is None:
        return None, ""
    if not isinstance(raw, dict):
        return None, "mustStayOn must be an object"
    if len(raw) > CHOICES_MAX:
        return None, f"mustStayOn may hold at most {CHOICES_MAX} devices"
    out = {}
    for key, on in raw.items():
        dev_id = _device_id(key)
        if dev_id is None or not isinstance(on, bool):
            return None, "mustStayOn must give each device id true or false"
        if out.setdefault(dev_id, on) is not on:
            return None, f"mustStayOn says both of device {dev_id}"
    return ({str(i): out[i] for i in sorted(out)} or None), ""


def choices(raw):
    """{device id: True or False} to act on, from whatever is stored. A store
    edited by hand is not trusted: an entry of another shape is left out."""
    out = {}
    if isinstance(raw, dict):
        for key, on in raw.items():
            dev_id = _device_id(key)
            if dev_id is not None and isinstance(on, bool):
                out[dev_id] = on
    return out


# How many watts mean that a thing is at work, where the pages' own figure is
# wrong for it (3.113.0): a boiler at rest draws six and its plug is no news.
RUNS_ABOVE_MAX = 3000


def clean_runs_above(raw):
    """({"<device id>": whole watts} or None, error) for a Settings save. None
    with no error means none is set, which removes the setting."""
    if raw is None:
        return None, ""
    if not isinstance(raw, dict):
        return None, "runsAbove must be an object"
    if len(raw) > CHOICES_MAX:
        return None, f"runsAbove may hold at most {CHOICES_MAX} devices"
    out = {}
    for key, watts in raw.items():
        dev_id = _device_id(key)
        if dev_id is None or not _whole_watts(watts):
            return None, f"runsAbove must give each device id whole watts from 1 to {RUNS_ABOVE_MAX}"
        if out.setdefault(dev_id, int(watts)) != watts:
            return None, f"runsAbove gives device {dev_id} two figures"
    return ({str(i): out[i] for i in sorted(out)} or None), ""


def _whole_watts(watts):
    return (isinstance(watts, (int, float)) and not isinstance(watts, bool)
            and 1 <= watts <= RUNS_ABOVE_MAX and watts == int(watts))


def runs_above(raw):
    """The same to act on, from whatever is stored: an entry of another shape
    is left out."""
    if not isinstance(raw, dict):
        return {}
    return {str(_device_id(k)): int(w) for k, w in raw.items() if _device_id(k) is not None and _whole_watts(w)}


def settled(rows, said):
    """The device ids that must stay on, lowest first. rows is [(id, name, True
    when the device says so itself)], said what the user has: the user wins."""
    return sorted({i for i, _name, itself in rows if said.get(i, itself)}
                  | {i for i, on in said.items() if on})
