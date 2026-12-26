#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    check.py
# Description: What this Mac has and what it still wants before Dashboards can
#              run. Reads only. --json for a program, --report for a file to
#              paste into a chat.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     0.1
import json
import os
import platform
import sys
import time

import house


def look():
    out = []

    def say(key, state, words, who="", more=None):
        # state: ok, wanted (must be put right), extra (only for some features), unknown
        out.append({"key": key, "state": state, "say": words, "who": who, **(more or {})})

    say("mac", "ok", f"macOS {platform.mac_ver()[0]} on {'Apple silicon' if platform.machine() == 'arm64' else 'an Intel processor'}.")
    srv, why = house.server()
    if not srv:
        say("indigo", "wanted", f"Indigo could not be asked: {why}.", "owner")
        return out
    ver = tuple(int(x) for x in srv["version"].split(".")[:2] if x.isdigit())
    say("indigo", "ok" if ver >= (2025, 2) else "wanted",
        f"Indigo {srv['version']} is running." if ver >= (2025, 2) else f"Indigo {srv['version']} is running. Dashboards needs 2025.2 or later.",
        "" if ver >= (2025, 2) else "owner", {"folder": srv["folder"]})
    at = house.port(srv["web"])
    status, _ = house.web("/", at=at, seconds=6)
    say("web", "ok" if status else "wanted",
        f"Indigo's web server answers on port {at}." if status else
        "Indigo's web server does not answer. In Indigo choose Indigo, Start Local Server, tick Allow remote access, and give it a user name and a good password.", "" if status else "owner", {"port": at})
    say("reflector", "ok" if srv["reflector"] else "extra",
        "The Indigo Reflector is set up." if srv["reflector"] else "There is no Indigo Reflector. It is not needed.")
    key, own, names = house.the_key(srv["folder"]), house.plugins_key(srv["folder"]), house.secret_names()
    if names == "unreadable":
        say("secrets", "wanted", "IndigoSecrets.py has a mistyped line, so no plugin can read it.", "owner")
    tried = house.web("/v2/api/indigo.devices", key, at=at, seconds=20)[0] if key and status else 0
    good = tried == 200
    if good and own:
        say("key", "ok", "The plugin has a key for the web server, and it works.")
    elif good:
        say("key", "wanted", "Indigo has a key of its own, but Dashboards has not been given one.", "owner")
    elif key and not tried:
        say("key", "unknown", "There is a key, but it could not be tried, because the web server did not answer.")
    elif key:
        say("key", "wanted", "The key that is kept here is refused. If it was made just now, the Indigo server has not been restarted since, or it is still starting: try again in a minute. If it came "
            "from an Indigo account, tick Enable OAuth and API Key authentication in Indigo, Start Local Server.", "owner")
    else:
        say("key", "wanted", "There is no key for the web server yet.", "owner")
    mine = house.plugins(srv["folder"]).get(house.PLUGIN_ID)
    new = bool(mine) and tuple(int(x) for x in mine.split(".") if x.isdigit()) >= house.OLDEST
    say("dashboards", "ok" if new and srv["runs"] else "wanted", f"Dashboards {mine} is installed and running." if new and srv["runs"] else
        f"Dashboards {mine} is on the Mac, but Indigo is not running it. If Indigo has just been started, try again in a minute. If not, enable it in Indigo, Plugins, or restart the Indigo server." if new else
        f"Dashboards {mine} is installed, and it is too old for this. Install the newest over it." if mine else "Dashboards is not installed yet.",
        "" if new and srv["runs"] else "both")
    if mine and at != house.plugins_port(srv["folder"]):
        say("port", "wanted", f"The web server is on port {at}, and Dashboards does not know. In Plugins, Dashboards, Configure set Indigo API URL to "
            f"http://127.0.0.1:{at}", "owner")
    if new and srv["runs"] and good:
        checks = house.setup_checks(house.dashboards("systemHealth", key, at=at)[1])
        if not checks:
            say("setup", "unknown", "Dashboards' own check could not be read. It may still be starting, so try again in a minute.")
        for c in checks:
            if not c.get("ok") and house.key_waits(own, c):
                say("reload", "wanted", house.KEY_WAITS, "owner")
            elif not c.get("ok") and c.get("label") != "The server's key":
                say("setup:" + str(c.get("label")), "extra" if c.get("optional") or c.get("label") == "The history" else "wanted", f"{c.get('label')}: {c.get('say')}")
    for name, what in (("ffmpeg", "camera pictures"), ("go2rtc", "live video")):
        p = house.find_program(name)
        say(name, "ok" if p else "extra", f"{name} is here." if p else f"{name} is not here. It is only needed for {what}.")
    brew = next((d for d in house.BREW if os.path.exists(d + "/brew")), "")
    say("homebrew", "ok" if brew else "extra", "Homebrew is here." if brew else "Homebrew is not here. It installs the camera programs.", "" if brew else "owner")
    if not brew and platform.machine() != "arm64":
        say("intel", "extra", "This is an Intel Mac, which Homebrew no longer supports. ffmpeg and go2rtc may not install, so cameras may not be possible.")
    ts = os.path.isdir("/Applications/Tailscale.app") or house.find_program("tailscale")
    say("tailscale", "ok" if ts else "extra", "Tailscale is here." if ts else "Tailscale is not here. It is only needed away from home.")
    return out


MARK = {"ok": "yes ", "wanted": "NO  ", "extra": " -  ", "unknown": " ?  "}


def words(found):
    return "\n".join(f"{MARK[f['state']]} {f['say']}" for f in found)


def report():
    """Everything the looking scripts found, in a file to paste into a chat."""
    import cameras
    import look as devices
    got, why = house.ask_indigo(devices.ASK, 60)
    text = "\n\n".join(["Dashboards set-up report, " + time.strftime("%d-%m-%Y %H:%M"),
                        "This holds the names of your devices and folders and the addresses of your cameras. It holds no password and no key.",
                        "THE MAC\n" + words(look()), "INDIGO\n" + (devices.words(devices.sort_out(got)) if got else why), "CAMERAS\n" + cameras.words(cameras.find())])
    path = os.path.expanduser("~/Dashboards set-up report.txt")
    with open(path, "w", encoding="utf-8") as f:
        f.write(text + "\n")
    return path


if __name__ == "__main__":
    if "--report" in sys.argv:
        print("Written to " + report())
        sys.exit()
    found = look()
    if "--json" in sys.argv:
        print(json.dumps(found, indent=1))
    else:
        print(words(found))
        wanted = [f for f in found if f["state"] == "wanted"]
        print(f"\n{len(wanted)} to put right before the dashboards can run." if wanted else "\nNothing is missing that the dashboards need.")
