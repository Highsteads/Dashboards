#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    dash_common.py
# Description: The constants, small pure helpers and the log() helper that
#              plugin.py and its mixin modules share (v3.32.0). They lived at
#              the top of plugin.py, where no mixin could import them without
#              importing plugin.py itself.
# Author:      CliveS & Claude Opus 5.5
# Date:        07-12-2026 23:15, 23:31 review fixes (1.2)
# Version:     1.3 (3.106.1: clean_floor_plan can leave out unknown keys for the read)
#              1.2 (3.77.0: each purifier's own lists, levoit_lists; 1.2 ASCII speeds, "none" dropped)

try:
    import indigo
except ImportError:
    pass

import json
import re
import logging
import os
from datetime import datetime

# Indigo sets cwd to Contents/Server Plugin/ at launch; captured at import, as
# plugin.py does, in case anything changes the working directory later.
SERVER_PLUGIN_DIR = os.getcwd()
CONTENTS_DIR      = os.path.dirname(SERVER_PLUGIN_DIR)

try:
    from plugin_utils import as_bool
except ImportError:
    # Fallback only if plugin_utils.py is missing from the bundle. A saved
    # checkbox arrives as a real bool, but a value written as a string (or a
    # device state from another plugin) does not, and bool("false") is True.
    def as_bool(value, default=False):
        if value is None or value == "":
            return default
        if isinstance(value, str):
            return value.strip().lower() not in ("false", "0", "no", "off")
        return bool(value)


# ============================================================
# Constants
# ============================================================

# Pages are mirrored into Web Assets/public/dashboards/ so IWS serves them
# WITHOUT HTTP Basic Auth. Indigo only treats the global /public/ namespace
# as anonymous — per-plugin `public/` subfolders still require auth.
PUBLIC_SUBDIR     = "dashboards"
INDEX_PATH        = f"/public/{PUBLIC_SUBDIR}/index.html"

# Source folder inside the plugin bundle that holds the HTML pages we mirror.
PAGES_SOURCE_DIR  = os.path.join(CONTENTS_DIR, "Resources", "static", "pages")

# Colour presets (v2.94.0). These used to live in room.html, where applying one
# meant the BROWSER firing three ordered commands — turn on, set brightness, set
# colour — each wrapped in an empty catch. A phone that locked, backgrounded the
# tab or lost signal between them left the lamp half-set, and said nothing. The
# sequence now runs on the server behind ONE request (the applyColour endpoint),
# so the table has to live here too: two copies of it would drift the moment one
# was edited. The page draws its buttons from `colourPresets` in config.js.
#
# mode is presentational — the page uses it to decide which swatch to draw. What
# the server acts on is which of the level keys are present.
COLOUR_PRESETS = {
    "warm":  {"label": "Warm white", "icon": "cloudsun", "mode": "white",
              "whiteTemperature": 2700, "brightness": 100},
    "movie": {"label": "Movie", "icon": "film", "mode": "color",
              "redLevel": 100, "greenLevel": 35, "blueLevel": 8, "brightness": 18},
}
# The colour keys setColorLevels accepts, and the range each is valid over. A
# request naming anything else, or a value outside the range, is REFUSED rather
# than clamped: a clamp turns a caller's mistake into a light that silently did
# something other than what was asked, which is the harder fault to spot.
_COLOUR_LEVEL_KEYS = {
    "redLevel":         (0, 100),
    "greenLevel":       (0, 100),
    "blueLevel":        (0, 100),
    "whiteLevel":       (0, 100),
    "whiteLevel2":      (0, 100),
    "whiteTemperature": (1000, 10000),
}

# The settings-store keys the Alerts page owns (3.47.0). The Settings page's
# save neither sets nor clears them: it carries the stored values over, as it
# does the stills token, so a Settings tab opened before a rule was added
# cannot save the rules away. alerts_mixin.py reads and writes them.
ALERT_STORE_KEYS = ("alertRules", "alertsActive", "alertEmail", "alertRulesRev", "alertLinkBase")

# Cameras configuration is now user-supplied via:
#   1. IndigoSecrets.DASHBOARDS_CAMERAS (JSON string or list of dicts), or
#   2. PluginConfig "camerasJson" textfield (JSON list).
# Each entry must have keys: host, name, vendor ("dahua", "hikvision" or
# "other"). An "other" camera also carries `rtsp`, its own stream address
# (3.52.0), since only Dahua and Hikvision have a known one.
# When empty, the camera grid, WebRTC and go2rtc are simply disabled.
#
# Order matters: the first entry is the default "focused" tile on
# cameras.html — it appears large at the top with the rest as a row of
# smaller tiles underneath. By default the LAST entry in the list is the
# "swap-out" cam — the one bumped to still when the user peeks at a tail-of-
# list camera. Override with PluginConfig "swapOutHost" if a different cam
# is better to drop from the live pool.
CAMERA_POLL_SECONDS  = 2.0                                 # snapshot poll interval per camera (drives all thumbnail tiles, including cameras with live viewers)
CAMERA_PASS_CLOSEST_S = 0.6                                # a pass that makes up for a late one comes no sooner than this after it
CAMERA_PASS_SLACK_S  = 1.5                                 # a camera is due this much early, so that such a pass takes its still: the poll less this must be under the line above
# 3.48.0: stills are taken only while a page is showing them. Each still opens a
# fresh RTSP session to the camera and waits for a keyframe (go2rtc keeps nothing
# open between frame.jpeg calls), so ten cameras every 2 s was five camera
# connections a second around the clock: ~4.4 Mbit/s in from the cameras and
# ~13 GB a day of JPEG writes, measured 25-09-2026, for pictures nobody saw.
CAMERA_WATCH_TTL_S   = 30.0                                # a camera counts as watched this long after a page last said so (pages report every 10 s)
CAMERA_WATCH_HOSTS_MAX = 64                               # the most hosts one watchCameras call may name
CAMERA_IDLE_MINUTES_DEFAULT = 5                           # an unwatched camera is still checked this often, so camera health and the hub's offline warning keep working
CAMERA_IDLE_MINUTES_MAX = 60                              # the most a saved stillsIdleMinutes may ask for (0 = never check an unwatched camera)
CAMERA_RECHECK_SECONDS = 30.0                             # an unwatched camera whose last still FAILED is tried again this soon, so "offline" (3 failures) shows in about a minute, not 15
CAMERA_WATCHED_RETRY_SECONDS = 10.0                       # a watched camera that has failed three times running is tried this often, not every 2 s: each try is two requests
CAMERA_STATUS_IDLE_SECONDS = 10.0                         # with no still being watched, go2rtc is asked and streams.json written this often (the pages call it stale at 60 s)
CAMERA_POLL_MAX_WORKERS = 9                                # concurrent snapshot fetches. Serially, nine cameras
                                                           # overran the 2s interval and each tile only refreshed
                                                           # every ~4.1s (measured); these are all network waits,
                                                           # so overlapping them costs nothing.
LIVE_POOL_SIZE       = 6                                   # how many cameras run live (WebRTC) on cameras.html at home; the rest poll stills
LIVE_POOL_MAX        = 12                                  # 3.46.0: the most a saved livePoolSize may ask for (each live tile is ~1 Mbit/s and a decoder)
CAMERA_HTTP_TIMEOUT  = 15.0                                # per-snapshot timeout (4K snapshots can take 5-10s on busy cams)
PRESENCE_REFRESH_SECONDS = 300                             # how often to re-run Presence_Watch.py (refreshes presence.json for the Presence tile — live-tonight needs periodic rebuilds)
LOG_WATCH_REFRESH_SECONDS = 3600                           # how often to re-run Log_Error_Watch.py (hourly by design — it dedupes against its own state file, so a double-run is harmless)
FP300_WATCH_REFRESH_SECONDS = 3600                         # how often to re-run FP300_Config_Watch.py (hourly — it only writes when a sensor has drifted AND is awake, so most ticks do nothing)
REFLECTOR_BW_REFRESH_SECONDS = 300                         # how often to sample the reflector tunnel's byte counters (5 min — the counters are cumulative, so the cadence only sets how finely an hour can be attributed, and each sample costs two short subprocess calls)
def normalise_deadline(text):
    """"HH:MM" -> "HH:MM" zero-padded, "" -> "", anything else -> None.

    An Indigo variable takes any string it is given, so junk written here would make
    Appliance_Scheduler.py warn and fall back every fifteen minutes for ever. Refuse at the
    door instead, and say what a good value looks like.
    """
    text = str(text or "").strip()
    if not text:
        return ""                       # empty is legitimate: it means "use the default"
    if text.count(":") != 1:
        return None
    hh, _, mm = text.partition(":")
    if not (hh.isdigit() and mm.isdigit()):
        return None
    hh, mm = int(hh), int(mm)
    if not (0 <= hh <= 23 and 0 <= mm <= 59):
        return None
    return f"{hh:02d}:{mm:02d}"


def normalise_appliance_key(text):
    """A scheduler appliance key, or None.

    Lower case, digits and single underscores only. It is interpolated into an Indigo
    variable name, and Indigo variable names may not contain spaces — so anything else is
    refused rather than quietly creating a variable no one can read back.
    """
    text = str(text or "").strip().lower()
    if not text or len(text) > 60:
        return None
    if not all(c.isalnum() or c == "_" for c in text):
        return None
    if text.startswith("_") or text.endswith("_") or "__" in text:
        return None
    if not text[0].isalpha():
        return None
    return text


LAUNDRY_REFRESH_SECONDS = 900                              # how often to re-run Appliance_Scheduler.py (15 min — the inputs are an hourly solar forecast, a half-hourly price and a battery that moves slowly, so a faster cadence would recompute the same answer; the page polls the file it writes, never the plugin)
NIGHT_SWEEP_REFRESH_SECONDS = 120                          # how often to re-run Night_Lights_Sweep.py (2 min — its own gap guard discards every streak if a run is more than 10 min after the last, so a slower cadence would stop it acting at all)


# Liveness stamp (v2.70.0). A /message/ request in flight when this plugin
# host stops wedges the ENTIRE IWS event loop for a fixed ~298 s (measured
# 6/6 across 11 restarts) — so the pages must stop calling /message/ BEFORE
# the host dies. The plugin heartbeats a tiny JSON stamp into the anonymous
# /public dir (IWS serves it itself, no plugin IPC, so it cannot wedge);
# dashboards-gate.js reads it and gates every /message/ poller. state flips
# to "stopping" in stopConcurrentThread — the earliest signal Indigo gives
# us, seconds before shutdown()'s 20-30 s worst-case teardown begins.
# Contains nothing sensitive: epochs and a state word only.
STAMP_FILENAME          = "changed.stamp"
STAMP_PERIOD_SECONDS    = 2.0     # heartbeat cadence (matches the camera poller)
STAMP_CHANGE_WRITE_GAP  = 1.0     # min gap between deviceUpdated-driven writes
# How long shutdown() holds the host ALIVE after the sentinel, before any
# teardown. The gate memoises its stamp verdict for STAMP_PERIOD_SECONDS, so
# a poll can fire on a verdict up to ~2 s stale — and a fast teardown
# (measured: stop to new boot in TWO seconds on this Mac) can kill the host
# inside that window, stranding exactly the request the stamp exists to
# prevent (live-hit on the third verification restart, 31-Jul-2026). 4 s
# covers the stale-verdict window plus the request itself, with margin.
STAMP_QUIESCE_SECONDS   = 4.0

# How long a window or door sensor may go unheard before its last state stops
# counting (3.74.0). 25 hours is what zigbee2mqtt itself waits before it calls
# a battery device offline, so no healthy sensor trips it; a house that knows
# its sensors' rhythm sets less. 0 switches the check off.
CONTACT_SILENT_HOURS_DEFAULT = 25
CONTACT_SILENT_HOURS_MAX = 24 * 30


# The floor plan (3.81.0): rooms drawn as outlines on one picture, each tied to
# a room name from rooms.json. Kept in the settings store as `floorPlan` and
# sent by the hidden floorPlan action behind the API key, never in rooms.json,
# which anyone who reaches the web server can read. Limits keep
# a hand-edited plan from growing without end; a bad one is refused with the
# part named, never half-kept.
FLOOR_PLAN_MAX_SHAPES = 80
FLOOR_PLAN_MAX_POINTS = 60
FLOOR_PLAN_SIZE_MIN = 50
FLOOR_PLAN_SIZE_MAX = 5000
# The keys each part of the plan may hold; any other is refused by name.
FLOOR_PLAN_KEYS = ("width", "height", "rooms", "shapes", "openings", "lines", "marks")
FLOOR_PLAN_ROOM_KEYS = ("room", "label", "points", "at", "size", "readings")
FLOOR_PLAN_SHAPE_KEYS = ("label", "points")
FLOOR_PLAN_OPENING_KEYS = ("id", "from", "to", "label", "kind", "hinge", "flip")


_NOT_USED_RE = re.compile(r"\bnot\s+used\b", re.IGNORECASE)


def is_not_used(name):
    """True for a device whose name says NOT USED (3.84.0): the spare
    second channel of a double wall switch, say. Dashboards leaves such a
    device off every page, whatever folder it sits in."""
    return bool(_NOT_USED_RE.search(str(name or "")))


def is_garage_door(dev):
    """A garage door, as the pages know one: a doorState, and garage in the type
    or the name. A washing machine has a doorState too."""
    return "doorState" in dev.states and "garage" in f"{dev.deviceTypeId} {dev.name}".lower()


# What a doorState says of the door. On its way counts as open, as it does on the
# Night check page; "unknown" and any other word say nothing, so what was known stands.
_DOOR_WORDS = {"closed": 0, "shut": 0, "open": 1, "opening": 1, "closing": 1, "moving": 1, "stuck": 1}


def door_open01(value):
    """1 for open, 0 for shut, None for a word that does not tell."""
    return _DOOR_WORDS.get(str(value or "").strip().lower())


def clean_floor_plan(raw, dropped=None):
    """(plan or None, error). The store's floorPlan key, cleaned for the page:
    {"width": w, "height": h, "rooms": [{"room", "label", "points", "at"?, "size"?}],
     "shapes": [{"label", "points"}]}. `rooms` tie an outline to a room name
    (two outlines may share one, as a hall and its lobby); `shapes` are
    fixtures such as wardrobes, drawn but not tied to a room. None or {} is
    no plan.

    A key the page never reads is refused by name, as a save must be. With
    `dropped` (a list, 3.106.1) such keys are left out instead and their
    places added to the list: the read for the page draws the rest of the
    plan rather than hiding all of it for one stray key."""
    if raw is None or raw == {}:
        return None, ""
    if not isinstance(raw, dict):
        return None, "floorPlan must be an object"

    # A key the page never reads is refused by name (review 16-12-2026): a
    # typing slip such as "opening" for "openings" used to save cleanly and
    # the windows simply never appeared.
    def unknown(item, allowed, what):
        extra = sorted(str(k) for k in item if k not in allowed)
        if extra and dropped is not None:
            dropped.extend(f"{what}.{k}" for k in extra)
            return ""
        if extra:
            return f"{what}.{extra[0]} is not one of {', '.join(allowed)}"
        return ""

    err = unknown(raw, FLOOR_PLAN_KEYS, "floorPlan")
    if err:
        return None, err

    def size(key):
        v = raw.get(key)
        if isinstance(v, bool) or not isinstance(v, (int, float)) or v != v \
                or not FLOOR_PLAN_SIZE_MIN <= v <= FLOOR_PLAN_SIZE_MAX:
            return None, (f"floorPlan.{key} must be a number from {FLOOR_PLAN_SIZE_MIN} "
                          f"to {FLOOR_PLAN_SIZE_MAX}")
        return (int(v) if v == int(v) else round(float(v), 1)), ""

    w, err = size("width")
    if err:
        return None, err
    h, err = size("height")
    if err:
        return None, err

    def points(pts, what):
        if not isinstance(pts, list) or not 3 <= len(pts) <= FLOOR_PLAN_MAX_POINTS:
            return None, f"{what}.points must be a list of 3 to {FLOOR_PLAN_MAX_POINTS} [x, y] pairs"
        out = []
        for p in pts:
            if not isinstance(p, (list, tuple)) or len(p) != 2:
                return None, f"{what}.points holds something that is not an [x, y] pair"
            x, y = p
            if any(isinstance(v, bool) or not isinstance(v, (int, float)) or v != v for v in (x, y)):
                return None, f"{what}.points holds a value that is not a number"
            if not (0 <= x <= w and 0 <= y <= h):
                return None, f"{what}.points has a point outside the {w} by {h} picture"
            out.append([round(float(x), 1), round(float(y), 1)])
        return out, ""

    def text(v, n):
        return str(v if v is not None else "").strip()[:n]

    out = {"width": w, "height": h, "rooms": [], "shapes": []}
    for key in ("rooms", "shapes"):
        items = raw.get(key, [])
        if not isinstance(items, list):
            return None, f"floorPlan.{key} must be a list"
        if len(items) > FLOOR_PLAN_MAX_SHAPES:
            return None, f"floorPlan.{key} may hold at most {FLOOR_PLAN_MAX_SHAPES} outlines"
        for i, item in enumerate(items):
            what = f"floorPlan.{key}[{i}]"
            if not isinstance(item, dict):
                return None, f"{what} must be an object"
            err = unknown(item, FLOOR_PLAN_ROOM_KEYS if key == "rooms" else FLOOR_PLAN_SHAPE_KEYS, what)
            if err:
                return None, err
            pts, err = points(item.get("points"), what)
            if err:
                return None, err
            # Too long is refused, never cut short: a room name cut short no
            # longer matches its room, and the page would draw it dead.
            label = text(item.get("label"), 10_000)
            if len(label) > 40:
                return None, f"{what}.label may be at most 40 characters"
            entry = {"label": label, "points": pts}
            if key == "rooms":
                room = text(item.get("room"), 10_000)
                if not room:
                    return None, f"{what}.room must name a room"
                if len(room) > 60:
                    return None, f"{what}.room may be at most 60 characters"
                entry["room"] = room
                # The room's size as the owner writes it ("3.5m x 2.6m"),
                # drawn under its name (3.82.0). Optional.
                room_size = text(item.get("size"), 10_000)
                if len(room_size) > 30:
                    return None, f"{what}.size may be at most 30 characters"
                if room_size:
                    entry["size"] = room_size
                if "label" not in item:
                    entry["label"] = room if len(room) <= 40 else ""
                    if not entry["label"]:
                        return None, f"{what} needs a label of at most 40 characters, as its room name is longer"
                # Where the words go, for a room whose middle falls outside
                # it (an L-shaped hall). Optional; inside the picture.
                at = item.get("at")
                if at is not None:
                    at_pts, err = points([at, at, at], what + ".at")
                    if err:
                        return None, f"{what}.at must be one [x, y] point inside the picture"
                    entry["at"] = at_pts[0]
                # Where each radiator's own reading is drawn (3.85.0), for a
                # room with two valves in different places, as a long hall.
                # Optional: [{"id": device id, "at": [x, y]}].
                readings = item.get("readings")
                if readings is not None:
                    if not isinstance(readings, list) or len(readings) > 8:
                        return None, f"{what}.readings must be a list of at most 8 entries"
                    rd = []
                    for j, rdg in enumerate(readings):
                        rw = f"{what}.readings[{j}]"
                        if not isinstance(rdg, dict):
                            return None, f"{rw} must be an object"
                        err = unknown(rdg, ("id", "at"), rw)
                        if err:
                            return None, err
                        rid = rdg.get("id")
                        if isinstance(rid, bool) or not isinstance(rid, int) or rid <= 0:
                            return None, f"{rw}.id must be a device id"
                        r_pts, err = points([rdg.get("at")] * 3, rw + ".at")
                        if err:
                            return None, f"{rw}.at must be one [x, y] point inside the picture"
                        rd.append({"id": rid, "at": r_pts[0]})
                    if rd:
                        entry["readings"] = rd
            out[key].append(entry)
    if not out["rooms"]:
        return None, "floorPlan.rooms must hold at least one room"
    # Windows and doors drawn where they are on a wall (3.88.0): each a
    # contact sensor's id and the two ends of its stretch of wall. Optional.
    openings = raw.get("openings")
    if openings is not None:
        if not isinstance(openings, list) or len(openings) > FLOOR_PLAN_MAX_SHAPES:
            return None, f"floorPlan.openings must be a list of at most {FLOOR_PLAN_MAX_SHAPES} entries"
        op_out = []
        for j, op in enumerate(openings):
            ow = f"floorPlan.openings[{j}]"
            if not isinstance(op, dict):
                return None, f"{ow} must be an object"
            err = unknown(op, FLOOR_PLAN_OPENING_KEYS, ow)
            if err:
                return None, err
            # No id (3.91.0): a door or window with no sensor, always drawn
            # shut, named by its optional label.
            oid = op.get("id")
            if oid is not None and (isinstance(oid, bool) or not isinstance(oid, int) or oid <= 0):
                return None, f"{ow}.id must be a device id"
            ends, err = points([op.get("from"), op.get("to"), op.get("from")], ow)
            if err:
                return None, f"{ow}.from and .to must each be one [x, y] point inside the picture"
            if ends[0] == ends[1]:
                return None, f"{ow}.from and .to must be two different points"
            entry = {"from": ends[0], "to": ends[1]}
            if oid is not None:
                entry["id"] = oid
            label = op.get("label")
            if label is not None:
                if not isinstance(label, str) or len(label) > 60:
                    return None, f"{ow}.label must be text of at most 60 characters"
                if label.strip():
                    entry["label"] = label.strip()
            # How it opens (3.89.0): hinged by default, from its `from` end,
            # outwards; or sliding. All optional.
            kind = op.get("kind")
            if kind is not None:
                if kind not in ("hinged", "sliding", "overhead"):
                    return None, f"{ow}.kind must be hinged, sliding or overhead"
                entry["kind"] = kind
            hinge = op.get("hinge")
            if hinge is not None:
                if hinge not in ("from", "to"):
                    return None, f"{ow}.hinge must be from or to"
                entry["hinge"] = hinge
            if op.get("flip") is not None:
                if not isinstance(op.get("flip"), bool):
                    return None, f"{ow}.flip must be true or false"
                entry["flip"] = op["flip"]
            op_out.append(entry)
        if op_out:
            out["openings"] = op_out
    # Plain lines (3.91.0), such as a roof ridge: each the two ends of a
    # straight line, drawn dashed. Optional.
    lines = raw.get("lines")
    if lines is not None:
        if not isinstance(lines, list) or len(lines) > FLOOR_PLAN_MAX_SHAPES:
            return None, f"floorPlan.lines must be a list of at most {FLOOR_PLAN_MAX_SHAPES} entries"
        ln_out = []
        for j, ln in enumerate(lines):
            lw_ = f"floorPlan.lines[{j}]"
            if not isinstance(ln, dict):
                return None, f"{lw_} must be an object"
            err = unknown(ln, ("from", "to"), lw_)
            if err:
                return None, err
            ends, err = points([ln.get("from"), ln.get("to"), ln.get("from")], lw_)
            if err:
                return None, f"{lw_}.from and .to must each be one [x, y] point inside the picture"
            if ends[0] == ends[1]:
                return None, f"{lw_}.from and .to must be two different points"
            ln_out.append({"from": ends[0], "to": ends[1]})
        if ln_out:
            out["lines"] = ln_out
    # Single lamps and sensors drawn where they are (3.92.0): a device id, a
    # point, and optionally whether it is a light or a motion sensor.
    marks = raw.get("marks")
    if marks is not None:
        if not isinstance(marks, list) or len(marks) > FLOOR_PLAN_MAX_SHAPES:
            return None, f"floorPlan.marks must be a list of at most {FLOOR_PLAN_MAX_SHAPES} entries"
        mk_out = []
        for j, mk in enumerate(marks):
            mw = f"floorPlan.marks[{j}]"
            if not isinstance(mk, dict):
                return None, f"{mw} must be an object"
            err = unknown(mk, ("id", "at", "kind"), mw)
            if err:
                return None, err
            mid = mk.get("id")
            if isinstance(mid, bool) or not isinstance(mid, int) or mid <= 0:
                return None, f"{mw}.id must be a device id"
            at, err = points([mk.get("at")] * 3, mw + ".at")
            if err:
                return None, f"{mw}.at must be one [x, y] point inside the picture"
            entry = {"id": mid, "at": at[0]}
            kind = mk.get("kind")
            if kind is not None:
                if kind not in ("light", "motion"):
                    return None, f"{mw}.kind must be light or motion"
                entry["kind"] = kind
            mk_out.append(entry)
        if mk_out:
            out["marks"] = mk_out
    return out, ""

# The Night check page (3.99.0): which windows and doors to the outside, which
# locks and which garage doors answer "is the house shut?". Device ids only.
# Kept in the settings store as `nightCheck`, set from the page's own chooser
# or the Settings page's text box, and sent by the hidden nightCheck
# action behind the API key. Absent, the page counts every window and door
# sensor, every lock and every garage door, and says it has not been chosen.
NIGHT_CHECK_KINDS = ("openings", "locks", "garages")
NIGHT_CHECK_MAX = 300


# Whose device is this? (3.100.0): the names a browser is offered, once, so the
# commands it sends can carry one. Kept in the settings store as `deviceNames`,
# sent only by the hidden deviceNames action behind the API key: config.js is
# public and says no more than whether there are any.
DEVICE_NAME_LEN = 40
DEVICE_NAMES_MAX = 20


def clean_device_names(raw):
    """(names, error). One line each, in the order given, each once without
    regard to case, blanks left out. [] (no error) switches the question off."""
    if raw is None:
        return [], ""
    if not isinstance(raw, list) or not all(isinstance(n, str) for n in raw):
        return [], "deviceNames must be a list of names"
    out, seen = [], set()
    for n in raw:
        name = " ".join("".join(c if c.isprintable() else " " for c in n).split())
        if len(name) > DEVICE_NAME_LEN:
            return [], f"deviceNames: \"{name[:20]}...\" is longer than {DEVICE_NAME_LEN} characters"
        if name and name.lower() not in seen:
            seen.add(name.lower())
            out.append(name)
    if len(out) > DEVICE_NAMES_MAX:
        return [], f"deviceNames may hold at most {DEVICE_NAMES_MAX} names"
    return out, ""


def clean_night_check(raw):
    """(setup or None, error). Each kind a list of device ids, whole numbers
    above zero, each once, in the order given. None (no error) for nothing at
    all, which removes the setting; a key that is not one of the three, or a
    list that is not a list of ids, is refused by name."""
    if raw is None:
        return None, ""
    if not isinstance(raw, dict):
        return None, "nightCheck must be an object"
    extra = [k for k in raw if k not in NIGHT_CHECK_KINDS]
    if extra:
        return None, f"nightCheck.{extra[0]} is not one of {', '.join(NIGHT_CHECK_KINDS)}"
    out = {}
    for kind in NIGHT_CHECK_KINDS:
        val = raw.get(kind)
        if val is None:
            continue
        if not isinstance(val, list):
            return None, f"nightCheck.{kind} must be a list of device ids"
        if len(val) > NIGHT_CHECK_MAX:
            return None, f"nightCheck.{kind} may hold at most {NIGHT_CHECK_MAX} devices"
        ids, seen = [], set()
        for v in val:
            if isinstance(v, bool):
                return None, f"nightCheck.{kind} must be a list of device ids"
            try:
                n = int(v)
            except (TypeError, ValueError, OverflowError):
                # OverflowError: JSON's Infinity and 1e999 read as float('inf')
                # (review 16-12-2026), which used to end the request in a 500.
                return None, f"nightCheck.{kind} must be a list of device ids"
            if n <= 0 or n >= 2 ** 63 or (isinstance(v, float) and v != n) or \
                    (isinstance(v, str) and v.strip() != str(n)):
                return None, f"nightCheck.{kind} must be a list of device ids"
            if n not in seen:
                seen.add(n)
                ids.append(n)
        out[kind] = ids
    if not out:
        return None, ""
    for kind in NIGHT_CHECK_KINDS:
        out.setdefault(kind, [])
    return out, ""


def clean_contact_silent(raw):
    """({"hours": h, "byDevice": {"<id>": h}}, error). The store's
    contactSilent key, cleaned for the pages: `hours` for every sensor,
    `byDevice` for one that checks in more often. A missing or empty value is
    the default; a bad one is named, never guessed at."""
    out = {"hours": CONTACT_SILENT_HOURS_DEFAULT, "byDevice": {}}
    if raw is None or raw == {}:
        return out, ""
    if not isinstance(raw, dict):
        return out, "contactSilent must be an object"

    def hours(v, what):
        if isinstance(v, bool):
            return None, f"{what} must be a number of hours"
        try:
            h = float(v)
        except (TypeError, ValueError, OverflowError):
            # OverflowError: a whole number too long for a float (review 16-12-2026).
            return None, f"{what} must be a number of hours"
        if h != h or h < 0 or h > CONTACT_SILENT_HOURS_MAX:
            return None, f"{what} must be between 0 and {CONTACT_SILENT_HOURS_MAX} hours"
        return (int(h) if h == int(h) else round(h, 2)), ""

    if raw.get("hours") is not None and raw.get("hours") != "":
        h, err = hours(raw.get("hours"), "contactSilent.hours")
        if err:
            return out, err
        out["hours"] = h
    by = raw.get("byDevice")
    if by is not None:
        if not isinstance(by, dict):
            return out, "contactSilent.byDevice must be an object of device id to hours"
        for k, v in by.items():
            try:
                dev_id = int(str(k).strip())
            except (TypeError, ValueError):
                return out, f"contactSilent.byDevice: {k!r} is not a device id"
            h, err = hours(v, f"contactSilent.byDevice[{dev_id}]")
            if err:
                return out, err
            out["byDevice"][str(dev_id)] = h
    return out, ""


def _safe_int_list(values):
    """Coerce a list to ints, dropping anything unconvertible. The old inline
    guard (`lstrip("-").isdigit()`) passed "--5" and int() then raised, 500ing
    the whole config save."""
    out = []
    for x in values or []:
        try:
            out.append(int(str(x).strip()))
        except (ValueError, TypeError):
            pass
    return out


# A camera host is interpolated into go2rtc.yaml RTSP producer lines and into
# WebRTC signalling URLs, so it is an IP address or a plain hostname and nothing
# else. ONE rule for the Settings save and the running list (review 24-09-2026).
CAMERA_HOST_RE = re.compile(r"^[A-Za-z0-9]([A-Za-z0-9.-]{0,252}[A-Za-z0-9])?$")


# The camera makes are CAMERA_VENDORS, defined beside CAMERA_MAKES below:
# every make with a known stream address, then "other" (3.52.0), any camera
# with the address typed in by its owner.
CAMERA_RTSP_MAX = 400
# An "other" camera's address is written into go2rtc.yaml, so it may hold the
# characters a stream address needs and nothing that could end a YAML value or
# start a new line: no spaces, quotes, "#", "@" or backslash. "@" is out
# because a login belongs in Configure, never in an address the Settings page
# shows to anyone holding the API key.
_RTSP_URL_RE = re.compile(r"^rtsps?://[A-Za-z0-9._~:/?&=%+,;!$*()-]+$", re.IGNORECASE)


def camera_rtsp_problem(url, host):
    """None when `url` is a usable stream address for an "other" camera at
    `host`, else what is wrong with it, worded to follow "its RTSP address".

    The address must point at the camera's own host. The login approved for a
    host is sent to whatever the address names, so an address that could name
    another machine would hand that login to it."""
    from urllib.parse import urlsplit
    url = str(url or "").strip()
    if not url:
        return "is missing (it looks like rtsp://192.168.1.50:554/stream1)"
    if len(url) > CAMERA_RTSP_MAX:
        return f"is longer than {CAMERA_RTSP_MAX} characters"
    if "@" in url:
        return ("must not carry a user name or password. Put the camera's login in "
                "Plugins > Dashboards > Configure instead")
    if not _RTSP_URL_RE.match(url):
        return ("must start rtsp:// or rtsps:// and hold no spaces, quotes or "
                "\"#\" characters")
    if "=****" in url or ":****" in url:
        return "has stars where its password was hidden, so type the real one in their place"
    if re.search(r"%(?![0-9A-Fa-f]{2})", url.split("?", 1)[0]):     # after a "?" go2rtc takes it as it is
        return "has a % that is not the start of a code such as %20"
    parts = urlsplit(url)
    try:
        parts.port
    except ValueError:
        return "has a port that is not a number"
    if (parts.hostname or "").lower() != str(host or "").lower():
        return f"must point at the camera's own host ({host})"
    return None


def camera_problem(cam):
    """None when a camera entry can be streamed, else why not, worded to
    follow "camera N". ONE rule for the Settings save, the MCP tool and the
    running list, so the three cannot disagree.

    An "other" camera must carry its own address. Any other make may (3.53.0):
    a typed address replaces the make's standard one, for a model that differs,
    and is held to exactly the same rule."""
    vendor = cam.get("vendor")
    if vendor not in CAMERA_VENDORS:
        return f"its make (vendor) must be one of {', '.join(CAMERA_VENDORS)}"
    host = str(cam.get("host") or "")
    if not CAMERA_HOST_RE.match(host):
        return ("its host must be an IP address or plain hostname "
                "(letters, digits, dots, hyphens)")
    typed = str(cam.get("rtsp") or "").strip()
    if vendor == "other" or typed:
        why = camera_rtsp_problem(typed, host)
        if why:
            return f"its RTSP address {why}"
    return None


def rtsp_with_login(url, user, pwd):
    """`url` with a login written in, both parts percent-encoded so nothing in
    them can change where the address points. A blank user means no login."""
    from urllib.parse import quote
    if not user:
        return url
    scheme, rest = url.split("://", 1)
    return f"{scheme}://{quote(user, safe='')}:{quote(pwd or '', safe='')}@{rest}"


def parse_camera_logins(value):
    """({host: (user, password)}, problem) from IndigoSecrets CAMERA_LOGINS or
    the Configure field of the same purpose (3.52.0): a login for one camera
    that differs from the shared one. Accepts a dict or its JSON text, each
    value {"user": ..., "password": ...}. Entries that are not usable are left
    out and counted; `problem` says so without quoting any value, because the
    values are passwords."""
    if value is None or value == "" or value == {}:
        return {}, None
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (ValueError, TypeError):
            return {}, "the camera logins are not valid JSON, so none are used"
    if not isinstance(value, dict):
        return {}, "the camera logins must be a JSON object keyed by camera host"
    out, bad = {}, 0
    for host, login in value.items():
        host = str(host).strip()
        if not isinstance(login, dict) or not CAMERA_HOST_RE.match(host):
            bad += 1
            continue
        user = str(login.get("user") or "").strip()
        pwd  = str(login.get("password") or login.get("pass") or "")
        if not user:
            bad += 1
            continue
        out[host] = (user, pwd)
    problem = None
    if bad:
        problem = (f"{bad} camera login{' was' if bad == 1 else 's were'} left out: each "
                   f"needs a camera host and a \"user\"")
    return out, problem


def dict_entries(value):
    """(entries, dropped): the dict items of a stored list, each copied, and
    how many items were not dicts (review 24-09-2026). A hand-edited
    favourites or customLinks entry that was not an object made config.js's
    build raise, which stopped startup before the proxy, go2rtc or the
    liveness stamp. A value that is not a list at all counts as one dropped."""
    if value is None or value == [] or value == "":
        return [], 0
    if not isinstance(value, (list, tuple)):
        return [], 1
    keep = [dict(v) for v in value if isinstance(v, dict)]
    return keep, len(value) - len(keep)


def _parse_cameras(value):
    """Parse camera config — accepts a JSON string, a Python list, or empty.

    Required keys per entry: ``host``, ``name``, ``vendor`` (in
    CAMERA_VENDORS). ``rtsp``, a typed stream address, is kept when given,
    and always for an "other" camera, which needs one.
    Optional: ``room`` — the dashboard room(s) this cam should also appear
    on. Either a string (``"Garage"``) for a single room or a list
    (``["Garage", "Hall"]``) so one camera can surface on multiple room
    pages. Each room name must match an entry in ROOM_FOLDERS to actually
    show; unrecognised names are silently ignored by the room template (the
    camera still appears on the main cameras page regardless).
    Invalid entries are silently dropped.
    """
    if not value:
        return []
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (ValueError, TypeError) as exc:
            # A typo in DASHBOARDS_CAMERAS / camerasJson used to read as
            # "0 cameras configured" with no clue why.
            log(f"[Cameras] camera config is not valid JSON ({exc}) — "
                f"no cameras will be configured until it is fixed", level="ERROR")
            return []
    if not isinstance(value, list):
        return []
    cleaned = []
    for entry in value:
        if not isinstance(entry, dict):
            continue
        if not all(k in entry for k in ("host", "name", "vendor")):
            continue
        # Preserve room as string OR list of strings. Downstream code in
        # _build_rooms_json normalises both to a list before lookup.
        raw_room = entry.get("room", "")
        if isinstance(raw_room, (list, tuple)):
            room_val = [str(x).strip() for x in raw_room if str(x).strip()]
        else:
            room_val = str(raw_room).strip()
        # `stream` picks which RTSP path the go2rtc config uses for this
        # camera's source — "main" or "sub2". Default is sub2 (see
        # CAMERA_DEFAULT_STREAM). Anything unknown silently falls back to
        # the default so a typo doesn't take a camera offline.
        stream = str(entry.get("stream", CAMERA_DEFAULT_STREAM)).lower().strip()
        if stream not in ("main", "sub2"):
            stream = CAMERA_DEFAULT_STREAM
        cam = {
            "host":   str(entry["host"]),
            "name":   str(entry["name"]),
            "vendor": str(entry["vendor"]).lower(),
            "room":   room_val,
            "stream": stream,
        }
        typed = str(entry.get("rtsp") or "").strip()
        if typed or cam["vendor"] == "other":
            cam["rtsp"] = typed
        cleaned.append(cam)
    return cleaned


def _detect_lan_ip():
    """Best-effort LAN IP detection (used in go2rtc WebRTC candidates +
    the startup log line that prints the go2rtc API URL).  Returns the
    first non-loopback IPv4 the host advertises, or '127.0.0.1' on
    failure.  No outbound connection is actually made."""
    import socket
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            # 198.51.100.1 is a TEST-NET-2 address — never routes anywhere,
            # but the kernel picks the correct source interface for it.
            s.connect(("198.51.100.1", 1))
            return s.getsockname()[0]
        finally:
            s.close()
    except Exception:
        return "127.0.0.1"


# ── Who the :8177 server trusts (3.60.0, audit DB-R1) ──────────────────────
# That server hands out the full API key (/bootstrap, with auto-seed on), the
# guest token and WebRTC camera set-up. It used to trust every private
# address, which takes in an IoT VLAN or a guest Wi-Fi as readily as the
# owner's own LAN. Now: loopback, Tailscale, the networks the Indigo Mac itself
# has an address on, and whatever the owner adds in Configure.
LOOPBACK_NETWORKS  = ("127.0.0.0/8", "::1/128")
TAILSCALE_NETWORKS = ("100.64.0.0/10", "fd7a:115c:a1e0::/48")
TRUSTED_NETS_TTL_S = 300          # re-read the Mac's interfaces every 5 minutes
IFCONFIG_PATH      = "/sbin/ifconfig"

_IFACE_HEADER_RE = re.compile(r"^(\S+?):\s+flags=\w+<([^>]*)>")
_INET_RE         = re.compile(r"^\s+inet\s+(\S+)(?:\s+-->\s+\S+)?\s+netmask\s+(\S+)")
_INET6_RE        = re.compile(r"^\s+inet6\s+(\S+)\s+prefixlen\s+(\d+)")


def interface_networks(ifconfig_text):
    """The networks this Mac has an address on, from `ifconfig -a` output.

    Only interfaces flagged UP count, so a dormant port that still holds an
    old address is not trusted. Loopback is left out (it is always trusted
    anyway). IPv6 scope suffixes (%en0) are dropped. Anything that does not
    parse is skipped, never fatal."""
    import ipaddress
    nets = []
    up = False
    for line in (ifconfig_text or "").splitlines():
        m = _IFACE_HEADER_RE.match(line)
        if m:
            flags = {f.strip().upper() for f in m.group(2).split(",")}
            up = "UP" in flags and "LOOPBACK" not in flags
            continue
        if not up:
            continue
        try:
            m4 = _INET_RE.match(line)
            if m4:
                addr, mask = m4.group(1), m4.group(2)
                if mask.lower().startswith("0x"):
                    mask = str(ipaddress.IPv4Address(int(mask, 16)))
                net = ipaddress.ip_network(f"{addr}/{mask}", strict=False)
            else:
                m6 = _INET6_RE.match(line)
                if not m6:
                    continue
                addr = m6.group(1).split("%", 1)[0]
                net = ipaddress.ip_network(f"{addr}/{m6.group(2)}", strict=False)
        except ValueError:
            continue
        if net.is_loopback or net in nets:
            continue
        nets.append(net)
    return nets


def parse_trusted_subnets(text):
    """(networks, bad_entries) from the Configure field: networks written as
    CIDR (192.168.2.0/24), separated by commas or spaces. A bare address
    counts as that one address. /0 is refused, because it would trust every
    address on the internet."""
    import ipaddress
    nets, bad = [], []
    for raw in re.split(r"[,\s]+", str(text or "").strip()):
        if not raw:
            continue
        try:
            net = ipaddress.ip_network(raw, strict=False)
        except ValueError:
            bad.append(raw)
            continue
        if net.prefixlen == 0:
            bad.append(raw)
            continue
        nets.append(net)
    return nets, bad


def address_in_networks(text, networks):
    """True when `text` is an address inside one of `networks`. An
    IPv4-mapped IPv6 address is judged as the IPv4 address it carries.
    Anything that is not an address is False."""
    import ipaddress
    try:
        addr = ipaddress.ip_address(str(text or "").strip().strip("[]").split("%", 1)[0])
    except ValueError:
        return False
    mapped = getattr(addr, "ipv4_mapped", None)
    if mapped is not None:
        addr = mapped
    return any(addr.version == n.version and addr in n for n in networks)

# The camera makes whose stream addresses are known (3.53.0; Dahua and
# Hikvision only before). {host} is the camera's address. There is no login in
# a template: rtsp_with_login adds the right one per camera, so every make and
# every typed address gets its login the same way. `main` is the full picture,
# `sub` the smaller stream the per-camera `stream: "sub2"` choice picks (the
# name is historic). An owner can type an address over any of these on the
# Settings page, which is how a model that differs from its maker's usual one
# still works; "other" is a camera with no template at all.
#
# Dahua's sub is subtype=2, the third stream, because the house this was built
# on uses it; plenty of Dahua models only have subtype=1, and the guide says to
# pick main or type the address when a Dahua shows nothing. Amcrest and Lorex
# are Dahua inside and Annke is Hikvision inside, so they share those paths but
# use the standard subtype=1 substream.
#
# Only Dahua and Hikvision have been proven on real cameras here. The rest are
# the makers' published addresses, checked against their own support pages on
# 27-09-2026 (Reolink's current form is Preview_01_*, which serves whatever
# codec the camera sends; Uniview's /unicast/... form is for its recorders, and
# /media/videoN for its cameras; Axis is asked for H.264 because a camera that
# defaults to H.265 will not play in most browsers). The guide's Cameras page
# carries each make's catches.
CAMERA_MAKES = {
    "dahua": {
        "label": "Dahua",
        "main":  "rtsp://{host}:554/cam/realmonitor?channel=1&subtype=0",
        "sub":   "rtsp://{host}:554/cam/realmonitor?channel=1&subtype=2",
    },
    "hikvision": {
        "label": "Hikvision",
        "main":  "rtsp://{host}:554/Streaming/Channels/101",
        "sub":   "rtsp://{host}:554/Streaming/Channels/102",
    },
    "amcrest": {
        "label": "Amcrest",
        "main":  "rtsp://{host}:554/cam/realmonitor?channel=1&subtype=0",
        "sub":   "rtsp://{host}:554/cam/realmonitor?channel=1&subtype=1",
    },
    "lorex": {
        "label": "Lorex",
        "main":  "rtsp://{host}:554/cam/realmonitor?channel=1&subtype=0",
        "sub":   "rtsp://{host}:554/cam/realmonitor?channel=1&subtype=1",
    },
    "annke": {
        "label": "Annke",
        "main":  "rtsp://{host}:554/Streaming/Channels/101",
        "sub":   "rtsp://{host}:554/Streaming/Channels/102",
    },
    "reolink": {
        "label": "Reolink",
        "main":  "rtsp://{host}:554/Preview_01_main",
        "sub":   "rtsp://{host}:554/Preview_01_sub",
    },
    "tapo": {
        "label": "TP-Link Tapo",
        "main":  "rtsp://{host}:554/stream1",
        "sub":   "rtsp://{host}:554/stream2",
    },
    "axis": {
        "label": "Axis",
        "main":  "rtsp://{host}:554/axis-media/media.amp?videocodec=h264",
        "sub":   "rtsp://{host}:554/axis-media/media.amp?videocodec=h264&resolution=640x360",
    },
    "foscam": {
        "label": "Foscam",
        "main":  "rtsp://{host}:88/videoMain",
        "sub":   "rtsp://{host}:88/videoSub",
    },
    "uniview": {
        "label": "Uniview",
        "main":  "rtsp://{host}:554/media/video1",
        "sub":   "rtsp://{host}:554/media/video2",
    },
}


CAMERA_VENDORS = tuple(CAMERA_MAKES) + ("other",)


def camera_make_address(vendor, host, stream):
    """The make's standard stream address for `host`, or "" for "other" or an
    unknown make. `stream` "main" gives the full picture, anything else the
    smaller stream."""
    make = CAMERA_MAKES.get(vendor)
    if not make:
        return ""
    return make["main" if stream == "main" else "sub"].format(host=host)


# Default stream when a DASHBOARDS_CAMERAS entry omits `stream` — sub2 saves
# CPU + bandwidth and quality is plenty for tile-sized viewing. Override per
# camera by setting `"stream": "main"` in IndigoSecrets.
CAMERA_DEFAULT_STREAM = "sub2"

# The plugin's own small HTTP server: WebRTC signalling, the API-key and
# guest bootstraps and the guest read path. LAN and Tailscale sources only;
# never port-forwarded, never fronted by the reflector. It also carried live
# MJPEG until v3.36.0.
PROXY_PORT     = 8177

# go2rtc — WebRTC video for the live camera tiles. The plugin generates a
# config.yaml at startup (RTSP URLs include DAHUA_USER/DAHUA_PASS) and runs
# go2rtc as a subprocess. Bind addresses:
#   :1984 — HTTP API, loopback only (signalling reaches it via the :8177 proxy)
#   :8555 — WebRTC media, UDP and TCP, straight to the browser
GO2RTC_BIN           = os.path.expanduser("~/bin/go2rtc")
# go2rtc.log is kept for triage only; start a fresh file past this size
# (checked at start AND on the 30 s supervision sweep while it runs).
GO2RTC_LOG_CAP_BYTES = 5 * 1024 * 1024
# When it stops: tried again after the first wait, which doubles up to the
# longest. A run as long as "good" brings the first wait back, and this many
# shorter ones in a row are one plain error (F-136).
GO2RTC_RETRY_S       = 30
GO2RTC_RETRY_MAX_S   = 600
GO2RTC_GOOD_S        = 600
GO2RTC_SHORT_RUNS    = 5
GO2RTC_API_PORT      = 1984
# Snapshots are only ever shown in a TILE — the hub's camera strip at ~215px
# and the cameras grid at about the same. They were being fetched at the
# camera's full resolution: 1280x720, 124-173 KB, for a 200px box. go2rtc will
# scale the frame for us (`&width=`), which costs it nothing extra because it
# is decoding the frame either way.
#   1280 -> 124 KB      640 -> 38 KB      480 -> 26 KB      320 -> 11 KB
# 640 keeps a focused tile looking respectable when it falls back to stills on
# a slow link, and is still a third of what was being sent.
CAMERA_SNAPSHOT_WIDTH = 640

# A SECOND, smaller copy of each snapshot, for the eight thumbnails in the grid.
# They are drawn about 300 px wide on a desktop and less than that on a phone, so
# sending them 640 px of picture was paying for detail no one can see. MEASURED
# across all nine cameras: 640 -> 33.2 KB each, 320 -> 12.3 KB each, so a grid
# pass drops from 299 KB to 111 KB. The focused tile keeps the full-size picture.
#
# The resize happens HERE, from the frame we already fetched, rather than by
# asking go2rtc for a second one at a different width. That was the obvious
# approach and it is wrong: eighteen frame requests a pass made go2rtc answer
# HTTP 500, because each camera was being asked to decode twice in quick
# succession. Resizing a frame already in memory costs about a millisecond and
# leaves the load on the cameras exactly as it was.
CAMERA_THUMB_WIDTH   = 320
# Pause before the single retry of a failed snapshot. 250 ms was measured, not
# guessed: over 270 requests, 4 came back HTTP 500 and all 4 succeeded at this
# delay, none needing a second attempt.
CAMERA_RETRY_DELAY   = 0.25
CAMERA_RETRY_MIN_S   = 0.5        # an alert's second try needs at least this long
CAMERA_THUMB_QUALITY = 72              # JPEG quality for the shrunk copy

GO2RTC_WEBRTC_PORT   = 8555
GO2RTC_RTSP_PORT     = 8554            # exposed for completeness; not used by the page

# Car charger (3.57.0): the Zappi plugin owns its devices and its Set Mode
# action; the chargerMode handler only checks and forwards. These tokens are
# that plugin's own (its Actions.xml setMode menu) and energy-calc.js's
# CHARGER_MODES — tests/test_charger_mode.py pins all three together.
CHARGER_PLUGIN_ID    = "com.clives.indigoplugin.zappi"
CHARGER_DEVICE_TYPE  = "zappi"
CHARGER_MODES        = ("fast", "eco", "ecoPlus", "stopped")
# A boost only runs in Eco or Eco+ (the Zappi plugin refuses it otherwise), and
# the Zappi plugin takes 1-99 kWh (zappi_api._kwh). 3.58.0.
CHARGER_BOOST_MODES  = ("eco", "ecoPlus")
CHARGER_BOOST_MAX_KWH = 99

# The weather station: the Weather page reads the Ecowitt plugin's devices by
# their states. Used only to say whether that page has anything to show.
ECOWITT_PLUGIN_ID    = "com.clives.indigoplugin.ecowitt"

# Air purifier (3.63.0): the Levoit Purifier plugin owns its devices and its
# actions; the levoitControl handler only checks and forwards. Each command is
# (that plugin's action id, the prop its action reads, the values allowed);
# for the mode, fan speed and automatic setting those values are the fallback,
# used only while the purifier publishes no lists of its own (3.77.0, below).
# The tokens are the Levoit plugin's own (Actions.xml, levoit_logic) and the
# Air page's; tests/test_levoit_control.py pins them together. On and off go
# through the ordinary /v2/api/command turnOn / turnOff - the device is a relay.
LEVOIT_PLUGIN_ID     = "com.clives.indigoplugin.levoit"
LEVOIT_DEVICE_TYPE   = "levoitPurifier"
LEVOIT_COMMANDS      = {
    "fanSpeed":       ("setFanSpeed",       "speed",      ("1", "2", "3", "4")),
    "mode":           ("setMode",           "mode",       ("auto", "manual", "sleep")),
    "autoPreference": ("setAutoPreference", "preference", ("default", "efficient", "quiet")),
    "childLock":      ("setChildLock",      "value",      ("on", "off")),
    "display":        ("setDisplay",        "value",      ("on", "off")),
}

# Each purifier's own lists (3.77.0). Purifier models differ: a Vital 100S has
# pet mode, an Everest Air turbo and three speeds, a Core 200S no automatic
# mode. The Levoit plugin publishes what the model takes as three String device
# states, each a comma-separated list ("auto,manual,sleep,pet", "1,2,3",
# "default,efficient,quiet"; an empty list means none). Levoit 1.1.0 writes them
# when the device starts, from the saved model, or its own wider fallback
# ("auto,manual,sleep,pet,turbo", "1,2,3,4") when the model is not known. When a
# purifier has published neither modes nor speeds - a Levoit plugin older than
# 1.1.0, or states left blank or reading "None" - the fixed lists above apply, as
# before 3.77.0. The word "none" is never a mode, speed or setting, so it is
# dropped wherever it appears. levoit-view.js reads them by the same rule;
# tests/fixtures/levoit_lists.json pins the two together.
LEVOIT_LIST_STATES   = {
    "mode":           "supportedModes",
    "fanSpeed":       "supportedFanLevels",
    "autoPreference": "supportedAutoPreferences",
}
LEVOIT_MAX_FAN_LEVEL = 20                     # no purifier has more; anything above is not a speed
_LEVOIT_WORD         = re.compile(r"^[a-z][a-z0-9_]{0,23}$")


def _levoit_tokens(value, speeds=False):
    """A comma-separated list state as a tuple of clean tokens, in order, once
    each. Anything that is not text gives (); a token that is not a plain word
    (or, for speeds, a whole number 1 to LEVOIT_MAX_FAN_LEVEL in ASCII digits)
    is dropped, so nothing odd can reach an action or a page. "none" is a
    placeholder, never a value, so it is dropped too."""
    if not isinstance(value, str):
        return ()
    out = []
    for raw in value.split(","):
        token = raw.strip().lower()
        if token == "none":
            continue
        if speeds:
            # str.isdigit() is True for "\u00b2" (int() refuses it) and for
            # Arabic-Indic digits (int() takes them, the page's /^\d+$/ does not).
            if not (token.isascii() and token.isdigit()) or not 1 <= int(token) <= LEVOIT_MAX_FAN_LEVEL:
                continue
            token = str(int(token))
        elif not _LEVOIT_WORD.match(token):
            continue
        if token not in out:
            out.append(token)
    if speeds:
        out.sort(key=int)
    return tuple(out)


def levoit_lists(states):
    """{"mode": (...), "fanSpeed": (...), "autoPreference": (...)} as one
    purifier publishes them, or None when it has published neither modes nor
    speeds (then LEVOIT_COMMANDS' fixed lists apply)."""
    try:
        get = states.get
    except AttributeError:
        return None
    lists = {command: _levoit_tokens(get(state), speeds=(command == "fanSpeed"))
             for command, state in LEVOIT_LIST_STATES.items()}
    if not lists["mode"] and not lists["fanSpeed"]:
        return None
    return lists


def levoit_allowed(states, command):
    """The values one purifier takes for a command: its own list where it
    publishes one, else LEVOIT_COMMANDS' fixed list."""
    lists = levoit_lists(states) if command in LEVOIT_LIST_STATES else None
    return lists[command] if lists is not None else LEVOIT_COMMANDS[command][2]


# ============================================================
# Helpers
# ============================================================

_LOG_LEVELS = {
    "DEBUG":   logging.DEBUG,
    "INFO":    logging.INFO,
    "WARNING": logging.WARNING,
    "ERROR":   logging.ERROR,
    "CRITICAL": logging.CRITICAL,
}


def _lvl(level):
    """Map a level NAME to a Python logging int.

    indigo.server.log(level=...) wants an int. A STRING is silently ignored
    and the line logs as plain Info, which hid every WARNING and ERROR raised
    through log() until this was corrected (21-07-2026).
    """
    if isinstance(level, int):
        return level
    return _LOG_LEVELS.get(str(level).upper(), logging.INFO)


# The module log() helper writes STRAIGHT to indigo.server.log, deliberately:
# that call bypasses the logging handlers altogether, so a WARNING or an ERROR
# reaches the shared event log whatever the Log Level pref is set to, and
# Log_Error_Watch.py reads the event log and nothing else.
#
# The cost of bypassing the handlers is that none of those 56 fault lines ever
# reached this plugin's OWN log file, while the routine narration moved there
# on 06-09-2026 - so diagnosing a fault meant reading two files side by side
# and interleaving them by hand. _FILE_MIRROR writes the same record a second
# time through the plugin's file handler alone, so one file holds the fault
# and the plumbing around it.
_FILE_MIRROR = None


def _install_file_mirror(file_handler):
    """Point the module log() helper at this plugin's own log file as well.

    A CHILD of the "Plugin" logger with propagate=False, carrying the file
    handler and nothing else. Both halves of that matter: propagation would
    take the record up to indigo_log_handler and write the event-log line a
    SECOND time, and the file handler is the same object self.logger writes
    through, so a mirrored fault interleaves with the surrounding _activity()
    lines in one file in the order they happened.

    plugin_base builds plugin_file_handler in its own __init__, so call this
    after super().__init__(). A host that could not create the log directory
    gets a StreamHandler instead and this still works; a host with no handler
    at all leaves the mirror off and log() behaves exactly as it did before.

    Mirrored lines are recognisable in plugin.log: the file handler's format
    carries the logger name, so they read "Plugin.eventlog.log:" where a
    self.logger line reads "Plugin.<method>:". They also lack the
    "[HH:MM:SS.mmm] " prefix, because plugin_utils attaches that filter to the
    "Plugin" logger itself and a child logger's records bypass it - no loss,
    since the file handler stamps its own timestamp on every line anyway.
    """
    global _FILE_MIRROR
    mirror = logging.getLogger("Plugin.eventlog")
    mirror.propagate = False
    # Replace, never append: a second __init__ in one process (which is what a
    # test run does) would otherwise stack the handler and write every mirrored
    # line twice. Detached in the no-handler case too, so a stale handler from
    # an earlier install cannot outlive it.
    for existing in list(mirror.handlers):
        mirror.removeHandler(existing)
    if file_handler is None:
        _FILE_MIRROR = None
        return None
    mirror.addHandler(file_handler)
    # The handler does the filtering, as it does for self.logger - see
    # _apply_log_level for why the logger is left wide open.
    mirror.setLevel(logging.DEBUG)
    _FILE_MIRROR = mirror
    return mirror


def log(message, level="INFO"):
    lvl = _lvl(level)
    # Event log FIRST, and unconditionally. If the mirror below ever throws,
    # the line that something is watching has already gone out.
    indigo.server.log(f"[{datetime.now().strftime('%H:%M:%S.%f')[:-3]}] {message}", level=lvl)
    if _FILE_MIRROR is not None:
        try:
            # The RAW message: the file handler stamps its own asctime, so
            # mirroring the event-log copy would date every line twice.
            _FILE_MIRROR.log(lvl, message)
        except Exception:
            # A logging failure must never take its caller down.
            pass
