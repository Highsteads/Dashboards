#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    prove.py
# Description: Whether the dashboards now work: the plugin's own check, the pages
#              a browser would open, the rooms, and a fresh picture from each
#              camera. Reads only. Says what does not work, and never says that
#              all is well when something could not be looked at.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     0.1
import sys
import time

import house

# What a room's page draws (SECTIONS in the plugin's room-view.js). Its "extras" are things it holds back.
SHOWN = ("lights", "motion", "radiators", "windows", "sensors", "switches", "fire", "doors", "cameras", "plugs", "appliances", "tv")
PAGES = ("index.html", "room.html", "cameras.html", "active.html", "settings.html")


def fresh_pictures(hosts, key, at, wait):
    """The cameras that give a new picture within `wait` seconds of being asked.
    One that nobody watches is only asked every few minutes, so an old picture
    says nothing."""
    began, fresh = time.time(), set()
    house.dashboards("watchCameras", key, {"hosts": hosts}, at)
    while True:
        st = house.web("/public/dashboards/streams.json", at=at, seconds=10)[1]
        seen = st.get("_cameraHealth") or {} if isinstance(st, dict) else {}
        fresh = {h for h in hosts if ((seen.get(h) or {}).get("lastOkTs") or 0) >= began - 1}
        if len(fresh) == len(set(hosts)) or time.time() - began > wait:
            return fresh
        time.sleep(2)


def held_back(drawn, rooms, devices):
    """The names of the devices that a room has and does not show."""
    names = {d.get("id"): d.get("name") for d in devices}
    return [f"{house.clean(names[i])} ({r})" for r in rooms for i in (drawn.get(r) or {}).get("extras") or [] if i in names]


def look(wait=30):
    good, bad = [], []
    srv, why = house.server()
    if not srv:
        return good, [f"Indigo could not be asked: {why}."]
    at, key = house.port(srv["web"]), house.the_key(srv["folder"])
    if not key:
        return good, ["There is no key for the web server, so nothing could be proved."]
    status, got = house.dashboards("getDashboardsConfig", key, at=at)
    if status != 200 or not isinstance(got, dict) or not got.get("ok"):
        return good, [f"Dashboards did not answer (it said {status}). Is it installed, and is it running?"]
    missing = [p for p in PAGES if house.web(f"/public/dashboards/{p}", at=at, seconds=10)[0] != 200]
    (bad if missing else good).append(f"These pages do not open: {', '.join(missing)}." if missing else "The pages open.")
    status, _ = house.web("/v2/api/indigo.devices", key, at=at)
    (good if status == 200 else bad).append("A page can read your devices." if status == 200 else f"A page cannot read your devices: the web server said {status}.")
    rooms = got["config"].get("roomFolders") or []            # what was chosen: with nothing chosen the plugin falls back on a list of its own
    status, made = house.web("/public/dashboards/rooms.json", at=at, seconds=10)
    drawn = (made.get("rooms") or {}) if isinstance(made, dict) else {}
    empty = [r for r in rooms if not any((drawn.get(r) or {}).get(s) for s in SHOWN)]
    left_off = held_back(drawn, rooms, got.get("devices") or [])
    if not rooms:
        bad.append("No room has been chosen yet.")
    if [r for r in rooms if r not in empty]:
        good.append(f"Rooms with something on their page: {', '.join(r for r in rooms if r not in empty)}.")
    if empty:
        bad.append(f"These rooms have nothing on their page: {', '.join(empty)}.")
    if left_off:
        good.append(f"Not on a room's page until the owner chooses them in Settings, under Rooms: {', '.join(left_off[:20])}"
                    + (f" and {len(left_off) - 20} more" if len(left_off) > 20 else "") + ".")
    if at != house.plugins_port(srv["folder"]):
        bad.append(f"A setup link would point at the wrong port. In Plugins, Dashboards, Configure set Indigo API URL to http://127.0.0.1:{at}")
    if not house.plugins_key(srv["folder"]):
        bad.append("Dashboards has no key of its own, so no phone can be paired. The owner runs secret.py key.")
    status, health = house.dashboards("systemHealth", key, at=at)
    if status == 503:                                   # it is being gathered: once more
        time.sleep(4)
        status, health = house.dashboards("systemHealth", key, at=at)
    checks = house.setup_checks(health)
    if not checks:
        bad.append("The plugin's own check could not be read.")
    for c in checks:
        if c.get("ok") or c.get("optional"):
            continue
        if house.key_waits(house.plugins_key(srv["folder"]), c):
            bad.append(house.KEY_WAITS)
        elif c.get("label") == "The history":            # the pages work without it: only the graphs of past days want it
            good.append(f"Only the graphs of past days are affected by this: {c.get('say')}")
        else:
            bad.append(f"{c.get('label')}: {c.get('say')}")
    cams = got["config"].get("cameras") or []
    if cams:
        fresh = fresh_pictures([c["host"] for c in cams], key, at, wait)
        approved = (got.get("cameraLoginHosts") or []) + (got.get("cameraOwnLoginHosts") or [])
        for c in cams:
            if c["host"] in fresh:
                good.append(f"{c['name']} gives pictures.")
            else:
                why = "" if c["host"] in approved or c.get("vendor") == "other" else (
                    "its address is not approved for your camera login (Plugins, Dashboards, Configure, Save, then Plugins, Dashboards, Reload), or ")
                bad.append(f"{c['name']} gives no picture. It may be that {why}its user name or password is not right, its video (RTSP) is switched off, "
                           "or it has no small third stream: put \"stream\": \"main\" on it in the plan and try again.")
            want = c.get("room") or []
            lost = [r for r in ([want] if isinstance(want, str) else want) if c["host"] not in {x.get("host") for x in (drawn.get(r) or {}).get("cameras") or []}]
            if lost:
                bad.append(f"{c['name']} is not on the page of: {', '.join(lost)}. Reload Dashboards, then look again.")
    return good, bad


if __name__ == "__main__":
    good, bad = look()
    print("\n".join(["Works:"] + [f"- {g}" for g in good] if good else []))
    print("\n".join(["\nDoes not work yet:"] + [f"- {b}" for b in bad]) if bad else "\nEverything that was looked at works.")
    sys.exit(1 if bad else 0)
