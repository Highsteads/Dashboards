#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    apply.py
# Description: Puts the agreed plan into Dashboards' settings, through the same
#              door as its Settings page. Without --yes it only says what would
#              change. It adds and does not take away: what the owner has set
#              already stays. --undo puts back what was there before.
#                apply.py plan.json          what would change
#                apply.py plan.json --yes    do it
#                apply.py --undo             put the last one back
#              plan.json: {"rooms": [folder names, in order],
#                "cameras": [{"host","name","vendor","rtsp"?,"stream"?,"home"?,"rooms"?}],
#                "favourites": [{"id","label"?}], "mustStayOn": [device ids]}
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     0.1
import copy
import json
import os
import re
import sys
import time

import house

KEPT = os.path.expanduser("~/Library/Application Support/Dashboards set-up")


LOGIN = re.compile(r"@|[?&;/](user(name)?|usr|login|pass(word|wd)?|pwd|psw)=", re.I)


def merged(now, plan, folders, devices, problem=lambda cam: None):
    """(new settings, what changes in words, what is wrong). `problem` is the
    plugin's own check of a camera."""
    new, said, wrong = copy.deepcopy(now), [], []
    names = {d["id"]: d["name"] for d in devices}
    unknown = set(plan) - {"rooms", "cameras", "favourites", "mustStayOn"}
    if unknown:
        wrong.append(f"the plan has parts that are not known: {', '.join(sorted(unknown))}")
    rooms = plan.get("rooms") or []
    for r in rooms:
        if r not in folders:
            wrong.append(f"there is no device folder called {r!r} in Indigo")
    had = list(new.get("roomFolders") or [])
    if rooms:
        new["roomFolders"] = [r for r in rooms if r in folders] + [r for r in had if r not in rooms]
        if new["roomFolders"] != had:
            said.append("Rooms: " + ", ".join(new["roomFolders"]))
    cams = new.setdefault("cameras", [])
    asked = plan.get("cameras") or []
    for c in asked:
        name, host = c.get("name"), c.get("host")
        old = next((x for x in cams if x.get("host") == host), None)
        if old and old.get("rtsp") and not c.get("rtsp"):
            c = {**c, "rtsp": old["rtsp"]}                     # one the owner typed in Settings, which may hold a login: kept, never shown
        if not all(c.get(k) for k in ("host", "name", "vendor")):
            wrong.append("a camera needs an address, a name and a make")
            continue
        if sum(x.get("host") == host for x in asked) > 1:
            wrong.append(f"{name}: two cameras have the address {host}. A video recorder cannot be used, only a camera with an address of its own")
            continue
        same = bool(old) and c.get("rtsp") == old.get("rtsp")
        if not same and LOGIN.search(str(c.get("rtsp") or "")):
            wrong.append(f"{name}: its video address holds a user name or a password, which must not be in a plan. "
                         "The owner types that address into Dashboards' Settings page, under Cameras")
            continue
        entry = {k: c[k] for k in ("host", "name", "vendor", "rtsp", "stream") if c.get(k)}
        why = None if same and old and c["vendor"] == "other" else problem({k: v for k, v in entry.items() if not (same and k == "rtsp")})
        if why:
            wrong.append(f"{name}: {why}")
            continue
        if any(alike(x.get("name")) == alike(name) for x in cams if x.get("host") != host):
            wrong.append(f"{name}: a camera at another address has that name or one too much like it. If it is the same camera at a new address, the owner changes the address in Settings")
            continue
        for r in c.get("rooms") or []:
            if r not in (new.get("roomFolders") or []):
                wrong.append(f"{name}: {r!r} is not one of the chosen rooms")
        was = (old or {}).get("room") or []
        was = [was] if isinstance(was, str) else list(was)
        entry_rooms = was + [r for r in c.get("rooms") or [] if r not in was]
        if entry_rooms:
            entry["room"] = entry_rooms
        if old is None:
            cams.append(entry)
            said.append(f"Camera: add {name} at {host}, {c['vendor']}" + (f", in {', '.join(entry_rooms)}" if entry_rooms else ""))
        else:
            for k, v in entry.items():
                if old.get(k) != v and not (k == "room" and v == was):
                    if k == "rtsp":
                        said.append(f"Camera at {host}: its video address changes")
                        old[k] = v
                        continue
                    said.append(f"Camera at {host}: {k} was {old.get(k) or 'not set'}, now {v if k != 'room' else ', '.join(v)}")
                    old[k] = v
        if c.get("home") and host not in (new.get("mainCameras") or []):
            new["mainCameras"] = list(new.get("mainCameras") or []) + [host]
            said.append(f"Home: show {name}")
    favs = new.setdefault("favourites", [])
    for f in plan.get("favourites") or []:
        if f.get("id") not in names:
            wrong.append(f"there is no device number {f.get('id')} in Indigo")
        elif not any(x.get("id") == f["id"] and x.get("type", "device") == "device" for x in favs):
            favs.append({"type": "device", "id": f["id"], "label": f.get("label") or names[f["id"]]})
            said.append(f"Home: a button for {names[f['id']]}")
    for i in plan.get("mustStayOn") or []:
        before = (new.get("mustStayOn") or {}).get(str(i))
        if i not in names:
            wrong.append(f"there is no device number {i} in Indigo")
        elif before is not True:
            new["mustStayOn"] = {**(new.get("mustStayOn") or {}), str(i): True}
            said.append(f"Never switched off from the pages: {names[i]}" + (". This changes what was chosen in Settings before" if before is False else ""))
    return new, said, wrong


def alike(name):
    return re.sub(r"[^a-z0-9]", "", str(name or "").lower())


def differ(was, now):
    """The parts that are not the same. Blank and absent are one."""
    return sorted(k for k in set(was) | set(now) if not k.startswith("_") and (was.get(k) or None) != (now.get(k) or None))


def holds(theirs, mine):
    """Whether all of `mine` is there. What the plugin adds of its own, such as
    a camera's usual stream, is no loss."""
    if isinstance(mine, dict):
        return isinstance(theirs, dict) and all(holds(theirs.get(k), v) for k, v in mine.items())
    if isinstance(mine, list):
        return isinstance(theirs, list) and len(theirs) == len(mine) and all(holds(t, m) for t, m in zip(theirs, mine))
    return theirs == mine


def settings():
    srv, why = house.server()
    if not srv:
        sys.exit(f"Indigo could not be asked: {why}.")
    at, key = house.port(srv["web"]), house.the_key(srv["folder"])
    if not key:
        sys.exit("There is no key for the web server yet. The owner makes one with secret.py key.")
    status, got = house.dashboards("getDashboardsConfig", key, at=at)
    if status != 200 or not isinstance(got, dict) or not got.get("ok"):
        sys.exit(f"Dashboards did not give its settings (answer {status}). Is it installed and running?")
    return got, key, at, srv["folder"]


def save(config, rev, key, at):
    """The plugin's reply, or (None, why) in its place when it refused."""
    status, got = house.dashboards("saveDashboardsConfig", key, {"config": config, "rev": rev}, at)
    if status != 200 or not isinstance(got, dict) or not got.get("ok"):
        return None, str(got.get("error") if isinstance(got, dict) else status)
    return got, ""


def kept_files():
    return sorted(f for f in (os.listdir(KEPT) if os.path.isdir(KEPT) else []) if f.startswith("change-") and f.endswith(".json"))


def keep(path, what):
    with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        json.dump(what, f, indent=1)


def undo():
    got, key, at, _ = settings()
    if not kept_files():
        sys.exit("There is nothing to put back.")
    path = os.path.join(KEPT, kept_files()[-1])
    with open(path, encoding="utf-8") as f:
        kept = json.load(f)
    since = differ(kept["after"], got["config"])
    if since:
        sys.exit(f"Nothing was put back. These settings have been changed since then, and would be lost: {', '.join(since)}. Change them in Settings instead.")
    old = dict(kept["before"])
    for part in set(got["config"]) - set(old):             # one that is left out of a save is kept, so say that it is to go
        old[part] = None
    reply, why = save(old, got.get("rev", ""), key, at)
    if not reply:
        sys.exit(f"Nothing was put back. Dashboards said: {why}")
    left = differ(kept["before"], settings()[0]["config"])
    if left:
        sys.exit(f"Most of it is back, but these are not as they were: {', '.join(left)}. Look at them in Settings.")
    os.rename(path, os.path.join(KEPT, "put-back-" + os.path.basename(path)))
    print("The settings are as they were before the last change." + (" Restart Dashboards for the cameras." if reply.get("cameraRestartNeeded") else ""))


def main(args):
    if "--undo" in args:
        return undo()
    files = [a for a in args if not a.startswith("--")]
    if len(files) != 1:
        sys.exit("Name the plan file.")
    got, key, at, folder = settings()
    problem = house.plugins_rules(folder)
    if not problem:
        sys.exit("The plugin's own rules for a camera could not be read, so nothing was done. Is the newest Dashboards installed?")
    with open(files[0], encoding="utf-8") as f:
        plan = json.load(f)
    new, said, wrong = merged(got["config"], plan, got.get("folders") or [], got.get("devices") or [], problem)
    if wrong:
        sys.exit("Nothing was changed, because of this:\n" + "\n".join("- " + w for w in wrong))
    if not said:
        print("Nothing to change: the settings already say all of this.")
        return
    print("\n".join("- " + s for s in said))
    if "--yes" not in args:
        print("\nNothing has been changed yet. Add --yes once the owner has agreed to this list.")
        return
    reply, why = save(new, got.get("rev", ""), key, at)
    if not reply:
        sys.exit(f"\nNothing was saved. Dashboards said: {why}")
    os.makedirs(KEPT, mode=0o700, exist_ok=True)
    path = os.path.join(KEPT, f"change-{time.strftime('%Y%m%d-%H%M%S')}.json")
    keep(path, {"before": got["config"], "after": new})
    try:
        after = settings()[0]["config"]
    except SystemExit as exc:
        sys.exit(f"Saved, but it could not be read back: {exc} Run this again in a minute, and it should say that there is nothing to change.")
    keep(path, {"before": got["config"], "after": after})
    lost = sorted(k for k, v in new.items() if not k.startswith("_") and v and not holds(after.get(k), v))
    print("\nSaved." if not lost else f"\nSaved, but Dashboards changed or left out something in: {', '.join(lost)}. Look at these in Settings.")
    for left_out in reply.get("dropped") or []:
        print(f"- Left out: {house.clean(left_out)}")
    if reply.get("refreshError"):
        print("- The pages were not made afresh. Choose Plugins, Dashboards, Regenerate Config + Resync Pages.")
    if reply.get("cameraRestartNeeded"):
        print("For the cameras, the owner chooses Plugins, Dashboards, Configure and presses Save, then Plugins, Dashboards, Reload.")


if __name__ == "__main__":
    main(sys.argv[1:])
