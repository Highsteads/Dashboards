#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    machines_mixin.py
# Description: Devices page (3.120.0): the computers' half of it. What this Mac
#              says of itself, what Tailscale says of the others, what a small
#              helper on another Mac has reported, and whether a chosen address
#              answers. It reads only: nothing here can switch, open or sign in
#              to a machine. The network, home and media cards are made in the
#              browser from Indigo's own devices.
# Author:      CliveS & Claude Opus 5.6
# Date:        29-12-2026
# Version:     1.0
#
# The helper is a shell script that this plugin hands out. It has a key of its
# own, which can do one thing: leave a report. It is not the Indigo key and
# opens nothing. A report is a handful of numbers and short names, each checked
# here, kept in memory only and never written to the public folder or the log.

import hmac
import json
import os
import platform
import re
import secrets as _stdlib_secrets
import shlex
import socket
import subprocess
import threading
import time
from collections import deque
from datetime import datetime

from dash_common import PROXY_PORT, log

TAILSCALE_PLACES = ("/Applications/Tailscale.app/Contents/MacOS/Tailscale",
                    "/opt/homebrew/bin/tailscale", "/usr/local/bin/tailscale")
MACHINES_TTL_S     = 20          # one look serves every page that asks within it
MACHINES_WAIT_S    = 0.15        # then the page is told "pending" and asks again
REPORT_MAX_BYTES   = 4096        # a real report is about 300
REPORTS_MAX        = 30          # machines remembered at once
RENAMED_S       = 300            # silent this long, a report of the same mark is of the old name
REPORTS_WRITE_S = 600            # kept on disk at most this often
REPORT_KEEP_S   = 60 * 86400     # and forgotten after this long without a word
TREND_POINTS       = 90          # one a minute: an hour and a half
TREND_EVERY_S      = 55
SETTING_MAX        = 40          # machines, or things, in the setting
CHECK_TIMEOUT_S    = 2

KINDS = ("mini", "laptop", "desktop", "nas", "phone", "tablet", "server", "router", "ap", "switch", "hub",
         "battery", "charger", "heating", "camera", "lock", "garage", "weather", "air", "washer", "fridge",
         "tv", "speaker", "box")
GROUPS = ("network", "home", "media")

# What a helper may say: name -> (lowest, highest). Anything else is dropped.
_NUMBERS = {"cpu": (0, 100), "mem_total": (0, 1e14), "mem_used": (0, 1e14), "pressure": (0, 4),
            "disk_total": (0, 1e16), "disk_free": (0, 1e16), "boot": (0, 1e11), "battery": (0, 100)}
_TEXTS   = {"mark": 40, "name": 60, "model": 40, "chip": 40, "os": 20, "power": 10}
_ID      = re.compile(r"[a-z0-9][a-z0-9-]{0,62}", re.ASCII)
_CHECK   = re.compile(r"([A-Za-z0-9][A-Za-z0-9.-]{0,120}):(\d{1,5})", re.ASCII)


# -- pure --------------------------------------------------------------------
def _text(value, most):
    """A short plain line: no control characters, no markup of its own."""
    return "".join(c for c in str(value or "") if c.isprintable()).strip()[:most]


def clean_report(fields):
    """One helper's report from {name: text}, or None when it is not one. A
    number that is missing or absurd is left out, never made a nought."""
    ident = str(fields.get("id") or "").lower()
    if not _ID.fullmatch(ident):
        return None
    out = {"id": ident}
    for key, most in _TEXTS.items():
        said = _text(fields.get(key), most)
        if said:
            out[key] = said
    for key, (low, high) in _NUMBERS.items():
        try:
            n = float(str(fields.get(key, "")).strip())
        except ValueError:
            continue
        if low <= n <= high:            # refuses nan too
            out[key] = round(n, 1)
    for used, whole in (("mem_used", "mem_total"), ("disk_free", "disk_total")):
        if used in out and not out[used] <= out.get(whole, 0):
            out.pop(used)
    return out


def _when(text):
    """Tailscale's time as seconds, or None for its "never" (year 1)."""
    try:
        t = datetime.fromisoformat(str(text).replace("Z", "+00:00"))
    except ValueError:
        return None
    return int(t.timestamp()) if t.year > 2000 and t.tzinfo else None


def tail_machines(status):
    """The machines in `tailscale status --json`, this one first. No address
    and no account goes with them. How a machine is reached is told only while
    something is passing: for an idle one Tailscale has no answer. Left out:
    somebody else's machine that was only shared into, and the exit nodes for
    hire (Mullvad's), of which there can be hundreds."""
    out = []
    for node in [status.get("Self")] + list((status.get("Peer") or {}).values()):
        if not isinstance(node, dict) or (out and (node.get("ShareeNode") or (node.get("Location") and node.get("ExitNodeOption")))):
            continue
        ident = str(node.get("DNSName") or "").split(".")[0].lower()
        if not _ID.fullmatch(ident):
            continue
        way = ""
        if node.get("Active") and out:
            way = "direct" if node.get("CurAddr") else "relay" if node.get("Relay") else ""
        out.append({"id": ident, "name": _text(node.get("HostName"), 60), "os": _text(node.get("OS"), 20),
                    "online": node.get("Online") is True, "seen": _when(node.get("LastSeen")),
                    "expires": _when(node.get("KeyExpiry")), "expired": node.get("Expired") is True,
                    "way": way, "self": not out})
    return out


def tail_address(status):
    """How another machine finds this one over Tailscale: its full name, which
    port 8177 knows as its own whatever this Mac is called, or its number
    where the name is of another kind (Headscale). "" when neither is there."""
    me = status.get("Self") if isinstance(status.get("Self"), dict) else {}
    name = str(me.get("DNSName") or "").rstrip(".").lower()
    if re.fullmatch(r"[a-z0-9.-]+\.ts\.net", name):
        return name
    return next((a for a in me.get("TailscaleIPs") or [] if re.fullmatch(r"[0-9.]{7,15}", str(a))), "")


def camera_rows(cameras, health):
    """[{name, state, at}] for the page: names and times, no address."""
    out = []
    for cam in cameras or []:
        said = health.get(cam.get("host")) if isinstance(cam, dict) else None
        if said:
            out.append({"name": _text(cam.get("name"), 60) or "Camera", "state": said["state"],
                        "at": int(said["lastOkTs"]) if said.get("lastOkTs") else None})
    return out


def _dev_id(value):
    return value if isinstance(value, int) and not isinstance(value, bool) and value > 0 else None


def clean_devices_page(raw):
    """(setting or None, error) for a Settings save of `devicesPage`:
    {"hide": [names], "machines": {id: {name, kind, note, plug, wifi, check, report}},
     "things": [{name, group, kind, devices, plug, wifi, page}]}. None with no
    error means nothing is said, which removes it: the page then goes by what
    it finds."""
    if raw is None:
        return None, ""
    if not isinstance(raw, dict):
        return None, "devicesPage must be an object"
    hide, machines, things = raw.get("hide") or [], raw.get("machines") or {}, raw.get("things") or []
    if not (isinstance(hide, list) and isinstance(machines, dict) and isinstance(things, list)):
        return None, "devicesPage needs a list to hide, an object of machines and a list of things"
    if max(len(hide), len(machines), len(things)) > SETTING_MAX:
        return None, f"devicesPage may hold at most {SETTING_MAX} of each"

    def common(entry, where):
        if not isinstance(entry, dict):
            return None, f"devicesPage: {where} must be an object"
        good = {}
        for key, most in (("name", 60), ("note", 60), ("wifi", 60)):
            if entry.get(key):
                good[key] = _text(entry[key], most)
        if entry.get("kind"):
            if entry["kind"] not in KINDS:
                return None, f"devicesPage: {where} has a kind that is not known"
            good["kind"] = entry["kind"]
        if entry.get("plug") is not None:
            if not _dev_id(entry["plug"]):
                return None, f"devicesPage: the plug of {where} must be a device id"
            good["plug"] = entry["plug"]
        return good, ""

    out = {}
    if hide:
        out["hide"] = sorted({_text(h, 60) for h in hide if isinstance(h, str) and h.strip()})
    for ident, entry in machines.items():
        if not _ID.fullmatch(str(ident)):
            return None, "devicesPage names a machine that cannot be one"
        good, err = common(entry, f"machine {ident}")
        if err:
            return None, err
        if entry.get("check"):
            found = _CHECK.fullmatch(str(entry["check"]))
            if not found or not 0 < int(found.group(2)) < 65536:
                return None, f"devicesPage: the check of machine {ident} must be an address and a port"
            good["check"] = str(entry["check"])
        if entry.get("report"):
            if not _ID.fullmatch(str(entry["report"])):
                return None, f"devicesPage: the report of machine {ident} must be a helper's name"
            good["report"] = str(entry["report"])
        out.setdefault("machines", {})[str(ident)] = good
    for entry in things:
        good, err = common(entry, "a thing")
        if err:
            return None, err
        ids = entry.get("devices") or []
        if not good.get("name") or entry.get("group") not in GROUPS:
            return None, "devicesPage: a thing needs a name and a group (network, home or media)"
        if not isinstance(ids, list) or len(ids) > SETTING_MAX or not all(_dev_id(i) for i in ids):
            return None, "devicesPage: a thing's devices must be a list of device ids"
        page = str(entry.get("page") or "")
        if page:
            if not re.fullmatch(r"[a-z0-9-]+\.html(\?[\w=&%-]*)?", page, re.ASCII):
                return None, "devicesPage: a thing's page must be one of these pages"
            good["page"] = page
        good.update(group=entry["group"], devices=ids)
        out.setdefault("things", []).append(good)
    return (out or None), ""


def helper_script(key, addresses):
    """What the other Mac runs once. It writes the reporter and a launchd job
    that runs it each minute. Everything is in that user's own Library, no
    password is asked for and nothing listens for a connection."""
    return (HELPER.replace("@KEY@", shlex.quote(key))
            .replace("@URLS@", shlex.quote(" ".join(addresses))))


HELPER = r'''#!/bin/sh
# Dashboards helper: tells the Indigo server how this Mac is, once a minute.
# It sends its name, model, macOS, processor, memory, disk, battery and when it
# started. It reads nothing else, takes no orders and opens no port.
# To remove it:  sh "$HOME/Library/Application Support/Dashboards Helper/report.sh" remove
{   # to the last line: a script that was cut off on its way does nothing at all
set -e
[ "$(uname)" = "Darwin" ] || { echo "This helper is for a Mac."; exit 1; }
[ "$(id -u)" != "0" ] || { echo "Run this as yourself, not with sudo."; exit 1; }
D="$HOME/Library/Application Support/Dashboards Helper"
J="$HOME/Library/LaunchAgents/com.clives.dashboards-helper.plist"
umask 077
mkdir -p "$D" "$HOME/Library/LaunchAgents"
MARK=$(sed -n 's/^MARK=\([A-Za-z0-9-]*\)$/\1/p' "$D/settings" 2>/dev/null || true)
[ -n "$MARK" ] || MARK=$(uuidgen)
cat > "$D/settings" <<EOF
KEY=@KEY@
URLS=@URLS@
MARK=$MARK
EOF
cat > "$D/report.sh" <<'EOF'
#!/bin/sh
PATH=/usr/bin:/bin:/usr/sbin:/sbin; export PATH; LC_ALL=C; export LC_ALL
D="$HOME/Library/Application Support/Dashboards Helper"
if [ "$1" = "remove" ]; then
  rm -f "$HOME/Library/LaunchAgents/com.clives.dashboards-helper.plist"
  [ -r "$D/settings" ] && . "$D/settings"
  TOLD=
  for U in $URLS; do     # so that the page does not wait for it
    printf 'X-Machine-Key: %s\n' "$KEY" | curl -fsS -o /dev/null --connect-timeout 4 --max-time 10 -H @- \
      --data-urlencode "id=$(scutil --get LocalHostName | tr 'A-Z' 'a-z')" --data "gone=1" "$U/machine/report" 2>/dev/null && { TOLD=1; break; }
  done
  rm -f "$D/settings" "$D/report.sh"; rmdir "$D" 2>/dev/null
  echo "The Dashboards helper is gone from this Mac."
  [ -n "$TOLD" ] || echo "The Dashboards could not be told, so its card stays there for a while."
  launchctl bootout "gui/$(id -u)/com.clives.dashboards-helper" 2>/dev/null
  exit 0
fi
. "$D/settings" || exit 1
CORES=$(sysctl -n hw.logicalcpu)
CPU=$(ps -A -o %cpu= | awk -v c="$CORES" '{s+=$1} END {p=s/c; if (p>100) p=100; printf "%.1f", p}')
MEM=$(sysctl -n hw.memsize)
USED=$(vm_stat | awk '/page size of/ {for (i=1;i<=NF;i++) if ($i=="of") z=$(i+1)}
  /^Pages active|^Pages wired down|^Pages occupied by compressor/ {gsub(/\./,"",$NF); n+=$NF; k++}
  END {if (z && k==3) printf "%.0f", n*z}')
V=/System/Volumes/Data; [ -d "$V" ] || V=/
DISK=$(df -k "$V" | awk 'NR==2 {printf "%.0f %.0f", $2*1024, $4*1024}')
BOOT=$(sysctl -n kern.boottime | sed -n 's/^{ sec = \([0-9]*\).*/\1/p')
BATT=$(pmset -g batt)
PCT=$(printf '%s\n' "$BATT" | sed -n 's/.*InternalBattery.*[^0-9]\([0-9][0-9]*\)%.*/\1/p' | head -1)
case "$BATT" in *"'AC Power'"*) POWER=mains;; *) POWER=battery;; esac
[ -n "$PCT" ] || POWER=
NAME=$(scutil --get ComputerName)
ID=$(scutil --get LocalHostName | tr 'A-Z' 'a-z')
for U in $URLS; do
  printf 'X-Machine-Key: %s\n' "$KEY" | curl -fsS -o /dev/null --connect-timeout 4 --max-time 10 -H @- \
    --data-urlencode "id=$ID" --data-urlencode "mark=$MARK" --data-urlencode "name=$NAME" --data-urlencode "model=$(sysctl -n hw.model)" \
    --data-urlencode "chip=$(sysctl -n machdep.cpu.brand_string)" --data-urlencode "os=$(sw_vers -productVersion)" \
    --data-urlencode "cpu=$CPU" --data-urlencode "mem_total=$MEM" --data-urlencode "mem_used=$USED" \
    --data-urlencode "pressure=$(sysctl -n kern.memorystatus_vm_pressure_level)" \
    --data-urlencode "disk_total=${DISK% *}" --data-urlencode "disk_free=${DISK#* }" --data-urlencode "boot=$BOOT" \
    --data-urlencode "battery=$PCT" --data-urlencode "power=$POWER" "$U/machine/report" 2>/dev/null && exit 0
done
exit 1
EOF
cat > "$J" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>com.clives.dashboards-helper</string>
<key>ProgramArguments</key><array><string>/bin/sh</string><string>$D/report.sh</string></array>
<key>StartInterval</key><integer>60</integer>
<key>RunAtLoad</key><true/>
<key>ProcessType</key><string>Background</string>
</dict></plist>
EOF
chmod 644 "$J"
launchctl bootout "gui/$(id -u)/com.clives.dashboards-helper" 2>/dev/null || true
if sh "$D/report.sh"; then echo "The first report has reached the Dashboards."
else echo "Set up, but the Dashboards did not answer. It tries again each minute."; fi
sleep 1
. "$D/settings"
case "$URLS" in *" "*) ;; *) echo "It can report at home only: Tailscale was not found on the Indigo Mac.";; esac
if launchctl bootstrap "gui/$(id -u)" "$J"; then echo "Done. This Mac shows on the Devices page within a minute."
else echo "It is in place, but macOS did not start it now. That is so when nobody is logged in on this Mac's own screen: it starts at the next login."; fi
}
'''


class MachinesMixin:

    # -- the helper's key ----------------------------------------------------
    def _machine_key(self):
        """The helpers' own key, made the first time it is wanted and kept
        beside the guest's (0600). "" when it cannot be kept: a key that a
        restart forgets would silence every helper without a word."""
        known = getattr(self, "_machine_key_known", "")
        if known:
            return known
        path = os.path.join(os.path.dirname(self._guest_token_path()), "machine_key.txt")
        try:
            if os.path.isfile(path):
                with open(path, encoding="utf-8") as f:
                    known = f.read().strip()
            if not known:
                known = _stdlib_secrets.token_urlsafe(24)
                fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    f.write(known)
        except OSError as exc:
            log(f"[Devices] The helpers' key could not be kept: {exc}", level="WARNING")
            return ""
        self._machine_key_known = known
        return known

    def _machine_key_ok(self, given):
        key = self._machine_key()
        return bool(key and given) and hmac.compare_digest(str(given).encode("utf-8", "replace"), key.encode("utf-8"))

    # -- reports ---------------------------------------------------------------
    def _machine_store(self):
        """The last report of each helper. They are kept over a restart, or a
        machine that died would go from the page with the next one."""
        store = self.__dict__.get("_machines")
        if store is None:
            # setdefault: two helpers reporting first get one store.
            store = self.__dict__.setdefault("_machines", {"lock": threading.Lock(), "reports": self._reports_kept(),
                                                           "trends": {}, "written": 0, "since": int(time.time())})
        return store

    def _reports_path(self):
        return os.path.join(os.path.dirname(self._guest_token_path()), "machine_reports.json")

    def _reports_kept(self):
        try:
            with open(self._reports_path(), encoding="utf-8") as f:
                kept = json.load(f)
            out = {}
            for r in kept if isinstance(kept, list) else []:
                good = clean_report(r) if isinstance(r, dict) else None
                at = r.get("at") if good else None
                if isinstance(at, int) and time.time() - REPORT_KEEP_S < at <= time.time():
                    out[good["id"]] = dict(good, at=at)
            return out
        except FileNotFoundError:
            return {}
        except (OSError, ValueError) as exc:
            self.logger.debug(f"[Devices] the last reports could not be read: {exc}")
            return {}

    def _keep_reports_at_stop(self):
        """So that the next start knows when each was last heard."""
        store = self.__dict__.get("_machines")
        if store and store["reports"]:
            with store["lock"]:
                self._keep_reports(store)

    def _tail_path(self):
        return os.path.join(os.path.dirname(self._guest_token_path()), "machine_tail.json")

    def _tail_kept(self):
        """The machines of the last good look, over a restart as well: with
        Tailscale stopped nothing else says that there were any."""
        if getattr(self, "_tail_last", None) is None:
            self._tail_last = []
            try:
                if time.time() - os.path.getmtime(self._tail_path()) > REPORT_KEEP_S:
                    return self._tail_last          # Tailscale was given up long ago
                with open(self._tail_path(), encoding="utf-8") as f:
                    kept = json.load(f)
                self._tail_last = [dict(m, seen=None) for m in kept if isinstance(m, dict) and _ID.fullmatch(str(m.get("id") or ""))
                                   and all(isinstance(m.get(k), str) for k in ("name", "os")) and isinstance(m.get("self"), bool)]
            except (OSError, ValueError, TypeError):
                pass
        return self._tail_last

    def _keep_tail(self, machines):
        """Written when a machine came, went or was renamed, and once a day."""
        def gist(ms):
            return [(m["id"], m["name"], m["os"], m["self"]) for m in ms]
        if gist(self._tail_kept()) != gist(machines) or not 0 <= time.time() - getattr(self, "_tail_written", 0) < 86400:
            self._tail_written = time.time()
            try:
                fd = os.open(self._tail_path(), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    json.dump([dict(m, seen=None, online=None, way="", expires=None, expired=False) for m in machines], f)
            except OSError as exc:
                self.logger.debug(f"[Devices] the machines could not be kept: {exc}")
        self._tail_last = machines

    def _keep_reports(self, store):
        """Called with the lock held, from a request's own thread."""
        path = self._reports_path()
        try:
            fd = os.open(path + ".new", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(list(store["reports"].values()), f)
            os.replace(path + ".new", path)
            store["written"] = time.time()
        except OSError as exc:
            self.logger.debug(f"[Devices] the reports could not be kept: {exc}")

    @staticmethod
    def _trend_add(store, ident, at, cpu, mem):
        """Called with the lock held."""
        line = store["trends"].setdefault(ident, deque(maxlen=TREND_POINTS))
        if not line or at - line[-1][0] >= TREND_EVERY_S or at < line[-1][0]:
            line.append((int(at), cpu, mem))

    def _take_machine_report(self, body):
        """One report from a helper, as it came. True when it was one."""
        from urllib.parse import parse_qsl
        try:
            fields = dict(parse_qsl(body.decode("utf-8"), max_num_fields=30))
        except ValueError:                       # not UTF-8, or too many fields
            return False
        report = clean_report(fields)
        if report is None:
            return False
        now, store = time.time(), self._machine_store()
        if fields.get("gone") == "1":            # its helper has been taken off
            with store["lock"]:
                store["trends"].pop(report["id"], None)
                if store["reports"].pop(report["id"], None):
                    self._keep_reports(store)
            return True
        mem = round(report["mem_used"] / report["mem_total"] * 100, 1) if report.get("mem_used") else None
        with store["lock"]:
            new = report["id"] not in store["reports"]
            # One mark is one helper: a Mac that has been renamed leaves no second card. But a
            # new Mac set up from an old one has its mark too, so only a silent one goes.
            for old in [i for i, r in store["reports"].items() if i != report["id"] and report.get("mark") and r.get("mark") == report["mark"]
                        and now - r["at"] > RENAMED_S]:
                store["reports"].pop(old)
                store["trends"].pop(old, None)
            store["reports"][report["id"]] = dict(report, at=int(now))
            self._trend_add(store, report["id"], now, report.get("cpu"), mem)
            while len(store["reports"]) > REPORTS_MAX:
                oldest = min(store["reports"], key=lambda i: store["reports"][i]["at"])
                store["reports"].pop(oldest)
                store["trends"].pop(oldest, None)
            if new or not 0 <= now - store["written"] < REPORTS_WRITE_S:
                self._keep_reports(store)
        return True

    # -- looking ---------------------------------------------------------------
    @staticmethod
    def _cpu_now():
        """How busy this Mac is, as a share of all its cores, or None."""
        try:
            said = subprocess.run(["/bin/ps", "-A", "-o", "%cpu="], capture_output=True, text=True,
                                  encoding="utf-8", errors="replace", timeout=5,
                                  env={"PATH": "/usr/bin:/bin", "LC_ALL": "C"}).stdout
            each = [float(x) for x in said.split()]
        except (OSError, ValueError, subprocess.SubprocessError):
            return None
        return round(min(100.0, sum(each) / (os.cpu_count() or 1)), 1) if each else None

    @staticmethod
    def _tailscale_now():
        """{"state": "ok"|"off"|"none"|"failed", "machines": [...]}. "none" is
        a Mac without Tailscale, which is no fault."""
        cli = next((p for p in TAILSCALE_PLACES if os.path.exists(p)), None)
        if not cli:
            return {"state": "none", "machines": []}
        try:
            # Without TAILSCALE_BE_CLI the Mac app's program takes a plugin's bare
            # environment for a double click and answers with a line of prose.
            said = subprocess.run([cli, "status", "--json"], capture_output=True, timeout=8,
                                  env={"PATH": "/usr/bin:/bin", "HOME": os.path.expanduser("~"),
                                       "TAILSCALE_BE_CLI": "1"}).stdout
            status = json.loads(said.decode("utf-8", "replace"))
            if status.get("BackendState") != "Running":
                return {"state": "off", "machines": []}
            return {"state": "ok", "machines": tail_machines(status), "address": tail_address(status)}
        except (OSError, ValueError, AttributeError, subprocess.SubprocessError):
            return {"state": "failed", "machines": []}

    @staticmethod
    def _answers(where):
        """Whether something takes a connection at "address:port". The
        connection is shut at once and nothing is sent."""
        host, port = where.rsplit(":", 1)
        for _ in range(2):              # one lost packet is not a machine that is down
            try:
                with socket.create_connection((host, int(port)), timeout=CHECK_TIMEOUT_S):
                    return True
            except (OSError, ValueError):
                continue
        return False

    def _devices_page_setting(self):
        """The setting as the page may use it: a store edited by hand that is
        not right is left out whole, and said once."""
        good, err = clean_devices_page((getattr(self, "cfg_store", None) or {}).get("devicesPage"))
        if err and getattr(self, "_devices_page_said", "") != err:
            log(f"[Devices] The setting was not used: {err}", level="WARNING")
        self._devices_page_said = err
        return good or {}

    def _machines_payload(self):
        """Off the dispatch path: a program and a few connections."""
        setting = self._devices_page_setting()
        tail, checks = self._tailscale_or_last(), {}
        asked = {i: m["check"] for i, m in (setting.get("machines") or {}).items() if m.get("check")}

        def ask(ident, where):
            checks[ident] = self._answers(where)
        # Together: one that hangs costs two seconds, not two for each. One that is
        # still looking its name up when the time is over has not answered.
        threads = [threading.Thread(target=ask, args=a, daemon=True) for a in asked.items()]
        for t in threads:
            t.start()
        for t in threads:
            t.join(2 * CHECK_TIMEOUT_S + 1)
        try:
            mac = self._mac_vitals()
        except Exception as exc:
            self.logger.debug(f"[Devices] this Mac could not be read: {exc}")
            mac = {}
        mac["cpu"], mac["os"] = self._cpu_now(), platform.mac_ver()[0]
        return {"tail": tail, "checks": {i: checks.get(i, False) for i in asked}, "mac": mac, "at": int(time.time()),
                "cameras": self._cameras_now()}

    def _tailscale_or_last(self):
        """What Tailscale says. When one look fails, the machines of the last
        good one, with nothing claimed of any: a card does not come and go."""
        found = self._tailscale_now()
        self._tail_address = found.pop("address", "") or getattr(self, "_tail_address", "")      # stays here
        if found["state"] == "ok":
            self._keep_tail(found["machines"])
        elif found["state"] in ("failed", "off"):
            found["machines"] = [dict(m, online=None, way="") for m in self._tail_kept()]
        return found

    def _cameras_now(self):
        """camera_rows() of what the camera poller last found."""
        try:
            health = self._camera_health_payload(self.cameras, self._cam_state, now=time.time(),
                                                 max_ok_age=self._camera_ok_max_age())
        except Exception as exc:
            self.logger.debug(f"[Devices] the cameras could not be read: {exc}")
            return []
        return camera_rows(self.cameras, health)

    def _sample_this_mac(self):
        """This Mac's place on the small charts, once a minute."""
        store, now = self._machine_store(), time.time()
        if now - store.get("sampled", 0) < TREND_EVERY_S:
            return
        store["sampled"] = now

        def work():
            cpu = self._cpu_now()
            with store["lock"]:
                self._trend_add(store, "", now, cpu, None)
        threading.Thread(target=work, name="devices-sample", daemon=True).start()

    # -- messages --------------------------------------------------------------
    def handleMachines(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/machines/  (3.120.0)
        Body: {} -> {ok, now, at, mac, tail, checks, reports, trends, setting};
        {"helper": true} -> {ok, line}: the line to paste on another Mac, which
        holds the helpers' key. Reads only."""
        refused = self._refuse_reflector(action, always=True, what="The computers are")
        if refused:
            return refused
        asked, reply = self._request_body(action)
        if reply:
            return reply
        if asked.get("helper") is True:
            return self._helper_line()
        lanes = getattr(self, "OFFPATH_LANES", None) or {}
        state, found = self._offpath_get("machines", self._machines_payload, MACHINES_TTL_S,
                                         wait=MACHINES_WAIT_S, lane="machines" if "machines" in lanes else None)
        if state == "failed":
            return self._evo_reply({"ok": False, "error": "the computers could not be read"}, status=500)
        if state != "fresh":
            return self._evo_reply({"ok": False, "pending": True,
                                    "error": "still looking at the computers"}, status=503)
        store = self._machine_store()
        with store["lock"]:
            reports = {i: {k: v for k, v in r.items() if k != "mark"} for i, r in store["reports"].items()
                       if time.time() - r["at"] < REPORT_KEEP_S}
            trends = {i: [list(p) for p in line] for i, line in store["trends"].items()}
        setting = self._devices_page_setting()
        # The address that is asked stays here: the page needs the answer, not the question.
        machines = {i: {k: v for k, v in m.items() if k != "check"} for i, m in (setting.get("machines") or {}).items()}
        return self._evo_reply(dict(found, ok=True, now=int(time.time()), reports=reports, trends=trends,
                                    since=store["since"],
                                    setting=dict(setting, machines=machines)))

    def _helper_addresses(self, patient=False):
        """Where a helper finds this server: over Tailscale, then at home. In
        that order, because Tailscale is sealed and a stranger's network may
        have something else at the home address. A
        `patient` caller has a thread of its own and can wait for the look."""
        from urllib.parse import urlparse
        port, out = PROXY_PORT, []
        if not getattr(self, "_tail_address", ""):          # nobody has looked since the start
            self._offpath_get("machines", self._machines_payload, MACHINES_TTL_S,
                              wait=10 if patient else MACHINES_WAIT_S, own_thread=patient)
        if getattr(self, "_tail_address", ""):
            out.append(f"http://{self._tail_address}:{port}")
        home = urlparse(self._lan_origin() or "").hostname
        if home:
            out.append(f"http://{home}:{port}")
        return out

    def _helper_line(self):
        key, places = self._machine_key(), self._helper_addresses()
        if not key or not places or getattr(self, "_proxy_server", None) is None:
            return self._evo_reply({"ok": False, "error": "the helper cannot be handed out just now"}, status=500)
        # Each address in turn, so that it works away from home as well.
        line = (f"for u in {' '.join(places)}; do curl -fsS --connect-timeout 5 "
                f"-H {shlex.quote('X-Machine-Key: ' + key)} $u/machine/helper && break; done | sh")
        return self._evo_reply({"ok": True, "line": line})

    # -- the :8177 routes ------------------------------------------------------
    def _machine_helper_out(self, handler):
        """GET /machine/helper with the key: the script itself."""
        body = helper_script(self._machine_key(), self._helper_addresses(patient=True)).encode("utf-8")
        handler.send_response(200)
        handler.send_header("Content-Type", "text/plain; charset=utf-8")
        handler.send_header("Cache-Control", "no-store")
        handler.send_header("Content-Length", str(len(body)))
        handler.end_headers()
        handler.wfile.write(body)

    def _machine_report_in(self, handler):
        """POST /machine/report with the key: 204 when it was taken."""
        try:
            length = int(handler.headers.get("Content-Length", ""))
        except (TypeError, ValueError):
            length = 0
        if not 0 < length <= REPORT_MAX_BYTES:
            handler.send_error(400, "body size out of range")
            return
        if not self._take_machine_report(handler.rfile.read(length)):
            handler.send_error(400, "not a report")
            return
        handler.send_response(204)
        handler.end_headers()
