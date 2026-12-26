#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    look.py
# Description: What is in Indigo, as Dashboards would use it: which folders are
#              rooms, which devices are in none, lights, heating, doors, locks,
#              meters, and what should never be switched off. Reads only and
#              needs no key. It suggests, the owner decides.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     0.1
import json
import re
import sys

import house

ASK = """
import json
f = {x.id: x.name for x in indigo.devices.folders}
def one(d):
    s = d.states
    return {"id": d.id, "name": d.name, "folder": f.get(d.folderId, ""), "kind": type(d).__name__, "plugin": d.pluginId,
            "type": d.deviceTypeId, "model": d.model, "sub": str(getattr(d, "subType", "") or ""), "enabled": d.enabled,
            "watts": any(k in s for k in ("curEnergyLevel", "power", "apower", "powerWatts")),
            "heat": "setpointHeat" in s, "lock": bool(d.ownerProps.get("IsLockSubType", False)),
            "opens": bool(getattr(d, "supportsOnState", False)) and type(d).__name__ == "SensorDevice"}
return json.dumps({"folders": list(f.values()), "devices": [one(d) for d in indigo.devices],
    "scenes": [{"id": a.id, "name": a.name} for a in indigo.actionGroups]})
"""

ROOM = re.compile(r"\b(kitchen|lounge|living|sitting|dining|diner|bed ?rooms?|bath ?room|shower|en ?suite|ensuite|toilet|loo|wc|cloak ?room|hall|"
                  r"hallway|landing|stairs|study|office|den|playroom|nursery|guest|family|snug|utility|laundry|pantry|larder|porch|conservatory|"
                  r"sun ?room|orangery|attic|loft|cellar|basement|garage|car ?port|workshop|shed|garden|patio|deck|drive|driveway|yard|"
                  r"outside|outdoors?|front|back|master|gym|cinema|theat(?:er|re)|library|studio|annexe?|summer ?house|greenhouse|pool)\b", re.I)
NOT_ROOM = re.compile(r"\b(test|spares?|old|unused|not[ _]used|archive|camera[s]?|plugins?|mqtt|zigbee2?mqtt|z-?wave|shelly|esphome|tasmota|virtual|"
                      r"timers?|network|unifi|system|server|weather|energy)\b", re.I)
# The plugin's own words (its stay_on.py), and more that are worth a question.
PLUGIN_WORDS = ("fridge", "fridges", "freezer", "freezers", "refrigerator", "server", "servers", "mac mini", "macmini", "mac studio", "mac pro", "imac",
                "i mac", "raspberry pi", "nas", "synology", "qnap", "diskstation", "disk station", "network", "router", "modem", "broadband", "internet",
                "ethernet", "gateway", "access point", "mesh", "range extender", "wifi extender", "wi fi extender", "repeater", "repeaters", "coordinator",
                "hue bridge")
ASK_TOO = ("hub", "mac", "indigo", "alarm", "boiler", "pump", "medical", "cpap", "oxygen", "aquarium", "fish tank", "sump", "septic", "ups", "recorder", "nvr", "dvr")
LIGHT = re.compile(r"\b(lights?|lamps?|led|bulbs?|spots?|spotlights?|uplighters?|chandelier|lantern)\b", re.I)
DOOR = re.compile(r"\b(doors?|windows?|gates?|skylights?|velux|hatch)\b", re.I)


def plain(name):
    """The words of a name in lower case: "Garage_Freezer" and "GarageFreezer"
    are both "garage freezer"."""
    return " ".join(re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+", str(name or ""))).lower()


def keep_on(name):
    text = f" {plain(name)} "
    return any(f" {w} " in text for w in PLUGIN_WORDS + ASK_TOO) and (not LIGHT.search(plain(name)) or " plug " in text)


def sort_out(got):
    devs = got["devices"]
    by = {}
    for d in devs:
        by.setdefault(d["folder"], []).append(d)
    rooms, unsure = [], []
    for name in got["folders"]:
        n = len(by.get(name, []))
        if NOT_ROOM.search(name.replace("_", " ")) or not n:
            continue
        (rooms if ROOM.search(name.replace("_", " ")) else unsure).append({"name": name, "devices": n})
    switches = [d for d in devs if d["kind"] in ("RelayDevice", "DimmerDevice") and not d["lock"]]
    return {
        "devices": len(devs),
        "rooms": rooms, "maybeRooms": unsure,
        "empty": [n for n in got["folders"] if not by.get(n)],
        "inNoFolder": [short(d) for d in by.get("", [])],
        "lights": [short(d) for d in switches if d["kind"] == "DimmerDevice" or LIGHT.search(plain(d["name"]))],
        "heating": [short(d) for d in devs if d["heat"] or d["kind"] == "ThermostatDevice"],
        "doors": [short(d) for d in devs if d["opens"] and DOOR.search(plain(d["name"]))],
        "locks": [short(d) for d in devs if d["lock"] or d["sub"] == "Lock"],
        "meters": [short(d) for d in devs if d["watts"]],
        "keepOn": [short(d) for d in switches if keep_on(d["name"])],
        "disabled": sum(1 for d in devs if not d["enabled"]),
        "scenes": len(got["scenes"]),
    }


def short(d):
    return {"id": d["id"], "name": house.clean(d["name"]), "folder": house.clean(d["folder"])}


def words(s):
    def names(rows, most=12):
        rows = [r["name"] + (f" ({r['devices']})" if "devices" in r else "") for r in rows]
        return ", ".join(rows[:most]) + (f" and {len(rows) - most} more" if len(rows) > most else "") if rows else "none"
    lines = [f"Indigo has {s['devices']} devices" + (f", {s['disabled']} of them disabled" if s["disabled"] else "") + f", and {s['scenes']} action groups.",
             f"Folders that look like rooms: {names(s['rooms'], 40)}."]
    if not s["rooms"] and not s["maybeRooms"]:
        lines.append("NO ROOMS: Dashboards makes a page for each room folder, and there is none with a device in it. The owner has to make a device folder "
                     "for each room in Indigo and put the devices in them first.")
    if s["maybeRooms"]:
        lines.append(f"Folders that may be rooms, ask the owner: {names(s['maybeRooms'], 40)}.")
    lines += [f"Devices in no folder: {names(s['inNoFolder'])}.", f"Lights: {names(s['lights'])}.", f"Heating: {names(s['heating'])}.",
              f"Doors and windows: {names(s['doors'])}.", f"Locks: {names(s['locks'])}.", f"Things that measure power: {names(s['meters'])}.",
              f"Perhaps never to be switched off, ask the owner: {names(s['keepOn'], 40)}."]
    return "\n".join(lines)


if __name__ == "__main__":
    got, why = house.ask_indigo(ASK, 60)
    if got is None:
        sys.exit(f"Indigo could not be asked: {why}.")
    s = sort_out(got)
    print(json.dumps(s, indent=1, ensure_ascii=False) if "--json" in sys.argv else words(s))
