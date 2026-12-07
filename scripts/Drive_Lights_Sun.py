#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    Drive_Lights_Sun.py
# Description: The outside lights — Garage Light, Front Door Light and Back Door
#              Light — on at 100% from sunset to sunrise, off the rest of the
#              time. One script owns them; it replaces seven separate pieces of
#              automation that used to share the job between them.
#
#              The FILE is still called Drive_Lights_Sun because the Dashboards
#              plugin ticks it by name; only the drive lights were here at the
#              start.
# Author:      CliveS & Claude Fable 5.1, Claude Opus 5.5, Claude Sonnet 5.5
# Date:        07-12-2026 20:24
# Version:     1.12
#
# v1.12 (07-12-2026, ShellyDirect deep review): the Christmas plug is not commanded while it
#   reads offline (ShellyDirect's deviceOnline False; a missing state counts as online), where it
#   used to be sent the same on or off every two minutes. One warning per outage, kept in
#   TICK_MEMORY, and one line when it is back. The first tick it is back sends the command the
#   window wants once, even if its on/off state already reads right, so an outage across sunset
#   or 10pm is caught up.
#
# v1.11 (07-12-2026, Z2M Bridge deep review): a zigbee2mqtt bridge tile whose status reads "not
#   answering" (z2mbridge 2.20.7: no answer to its health check) pauses the colours as "offline"
#   does, with the reason "the zigbee2mqtt bridge is not answering".
#
# v1.10 (07-12-2026, Z2M Bridge deep review): the "paused" flag is cleared when a colour loop ends
#   (at 10pm, on lease expiry or when the fade is no longer wanted) and when a new loop starts, so
#   an outage that was still going when the loop ended does not silence the next night's warning.
#
# v1.9 (07-12-2026, Z2M Bridge deep review): FADE_VERSION now follows the script version, so an
#   install replaces a running colour loop at once instead of at the next sunset. The link check
#   finds the light's own bridge tile once and keeps its id in the loop's memory, fetching only
#   that device on each pass (it looks again if the tile vanishes), where it used to walk every
#   device twice per send. One warning per outage, even when the reason text changes.
#
# v1.8 (07-12-2026, Z2M Bridge deep review): the colour cycle no longer keeps sending while the
#   plugin cannot deliver. Each send of the plugin's publishCustom action logs a WARNING and an
#   ERROR in the Event Log when its MQTT link is down, about 24 lines a minute at 5 s a colour.
#   Now a send is skipped while the light reads offline or carries an errorState, or while its
#   bridge's coordinator tile shows the plugin's MQTT link lost or the bridge offline, and a send
#   after which the tile shows that backs off for 60 s. One warning per outage. The tile is
#   refreshed every 5 s, so the first send after a drop can still go undelivered.
#
# v1.7 (02-12-2026, CliveS & Claude Sonnet 5.5): the Garage Light now goes round
#   green, red and blue, 5 seconds per colour, each blending into the next. A
#   2-minute tick cannot do that, and a 5-second Script Ticker job would stall
#   behind the slower ones, so the tick starts a small background loop and keeps
#   it alive. The loop stops itself at 10pm (and puts the bulb back to white),
#   when the Christmas plug is disabled, or 5 minutes after the ticks stop.
#
# v1.6 (02-12-2026, CliveS & Claude Sonnet 5.5): the Garage Light (a colour Hue
#   bulb) fades between red and green, swapping each run, over the Christmas
#   plug's hours (sunset to 10pm), then goes back to white. The Christmas plug is
#   the season switch: disable it and the fade stops too.
#
# v1.5 (02-12-2026, CliveS & Claude Sonnet 5.5): the Garage Christmas Lights Plug
#   (outdoor LEDs, a Shelly) comes on at sunset with the other outside lights and
#   goes off at 10pm. It starts at sunset on 02-12-2026, so switching it on by
#   hand that afternoon to find it was not undone. After Christmas: switch it off
#   and disable the device in Indigo, and this script leaves it alone.
#
# v1.4 (06-11-2026, CliveS & Claude Opus 5.5): all three cameras — Front Door,
#   Drive and Garage — now have their white lights on (Manual) from sunset to
#   sunrise and Off by day, instead of the Drive and Garage cameras deciding for
#   themselves on Auto. Every lighting profile a camera lists is set, because the
#   Garage camera switches profiles by its own day/night setting.
#
# v1.3 (05-11-2026, CliveS & Claude Opus 5.5): the Front Door CAMERA's own white
#   lights follow the same window. Its lighting was on Auto, set exactly like the
#   Drive camera, but with the Front Door Light at 100% all night the scene never
#   looks dark to it, so its four LEDs stayed off (measured: still off at the
#   highest Auto sensitivity, on at once in Manual). So from sunset to sunrise the
#   camera is put in Manual (lights on) and in daylight back to Auto. One HTTP
#   check every 30 minutes at most, sooner when the wanted mode changes.
#
# v1.2 (09-09-2026): the Back Door Light joins them. It used to be driven by the
#   side passage motion sensors — motion turns it on, a one-minute timer turns it
#   off again — and all three of those sensors had been dead for months (the
#   front one since October 2025) before anything noticed. The sensors, their
#   triggers, the timer and both side-passage scripts are gone; the light is now
#   simply on from sunset to sunrise like its neighbours. It is the same kind of
#   device as the other two — a z2m Hue bulb reported as a DimmerDevice — so the
#   loop below needed nothing but the extra entry.
#
# v1.1 (02-09-2026, Dashboards deep review): a bulb that reads back 98-99%
#   after a setBrightness(100) is at full brightness — z2m maps the 0-254
#   Zigbee level to 0-100, and an exact `>= 100` would re-send every two
#   minutes all night. And the warnings for a missing or unreadable device fire
#   once per change, not every tick, using the TICK_MEMORY the Dashboards
#   plugin hands in (an empty dict when run by hand, so every warning fires).
#
# WHAT THIS REPLACED (all disabled 28-08-2026, not deleted — re-enable to revert)
#   schedule 664354581  Drive Light On At Sunset +30 Minutes
#   schedule 811853343  Drive Lights Off @ 23.50
#   trigger  116463730  Drive Garage Door Left Motion Turn On Garage Light
#   trigger  361163331  Drive Garage Door Right Motion Turn On Garage Light
#   trigger  1221572369 Drive Front Door Motion Sensor Turn On Entrance Light
#   trigger  932183569  Drive Lights Off When Lux Level Is False
#   trigger  1465160120 Drive Lights Off When No Motion Detected
#
# The three motion triggers had to go rather than merely being left alone: each
# turned the lights on with auto_complement_seconds=120, so any movement on the
# drive after dark would have switched them OFF two minutes later — the one
# thing an all-night light must not do.
#
# WHY A TICKED SCRIPT AND NOT A SCHEDULE
# indigo.schedule.create() takes no ACTION STEP, and a schedule's timing fields
# are read-only through the API, so neither making a new schedule nor retiming
# the old one is possible from here. This is ticked every 2 minutes by the
# Dashboards plugin, alongside the night sweep.
#
# Being ticked rather than fired once at sunset is the better shape anyway: it
# SELF-HEALS. A missed Zigbee command, a bulb that dropped off the mesh and came
# back, a power cut at 3am — the next tick puts it right, where a single
# sunset-edge command would have left the light wrong until the following night.

import json
import logging
import re
import threading
import time
from datetime import date, datetime, timedelta

# ======================================
# CONFIGURATION
# ======================================
DEVICE_IDS = {
    "garage_light"     : 1641214619,   # "Garage Light"      (Hue A60, z2m)
    "front_door_light" : 1791262116,   # "Front Door Light"  (Hue A60, z2m)
    "back_door_light"  : 10602184,     # "Back Door Light"   (z2mLight, added 09-09-2026)
}

# The outdoor Christmas LEDs (v1.5): sunset to 10pm only.
XMAS_PLUG_ID     = 1314649474             # "Garage Christmas Lights Plug" (ShellyDirect)
XMAS_OFF_HOUR    = 22                     # off at 10pm
XMAS_FIRST_NIGHT = date(2026, 12, 2)      # not touched before this day's sunset

# The colour cycle (v1.7), on the Garage Light while the Christmas plug is
# enabled and in its hours.
FADE_LIGHT_ID    = 1641214619             # "Garage Light"
FADE_COLOURS     = (("green", "#00FF00"), ("red", "#FF0000"), ("blue", "#0000FF"))
FADE_SECONDS     = 5                      # one colour every 5 s, blending all the way
FADE_BACKOFF_SECONDS = 60                 # wait this long after a send the plugin could not deliver
FADE_LEASE       = 300                    # the loop stops this long after the last tick
FADE_VERSION     = "1.12"                  # keep equal to the header Version: a change replaces a running loop
WHITE_MIREDS     = 157                    # about 6,400 K, the white it had before
Z2M_PLUGIN_ID    = "com.clives.indigoplugin.z2mbridge"

# The cameras' own white lights (v1.3 Front Door, v1.4 all three). Each address
# is read from the camera's DahuaEvents device, so a DHCP move or a new camera
# needs no edit here.
CAMERAS = {
    "front"  : (1314507580, "Front Door"),  # "Front Door Person" (DahuaEvents)
    "drive"  : (1083620697, "Drive"),       # "Drive Person"
    "garage" : (1166250201, "Garage"),      # "Garage Person"
}
CAM_MODE_DARK         = "Manual"           # lights on
CAM_MODE_LIGHT        = "Off"              # lights off
# Profile [0][0][0] is the one the Front Door and Drive cameras use all the time
# (VideoInMode Mode=0). It must be in the reply; every other [0][N][0] profile
# the camera lists is set to match.
CAM_MODE_KEY          = "Lighting_V2[0][0][0].Mode"
CAM_MODE_RE           = re.compile(r"^table\.(Lighting_V2\[0\]\[\d+\]\[0\]\.Mode)=(.*)$")
CAM_RECHECK_SECONDS   = 1800             # re-read the camera at most this often
CAM_RETRY_SECONDS     = 300              # after a failure, try again this soon
CAM_TIMEOUT_SECONDS   = 5
SECRETS_PATH          = "/Library/Application Support/Perceptive Automation/IndigoSecrets.py"

BRIGHTNESS = 100        # per CliveS: full brightness, not a dimmed level
BRIGHTNESS_SLACK = 2    # a bulb reporting 98-99% after a 100% command is AT 100%

_MEM = globals().get("TICK_MEMORY")
_TICKED = isinstance(_MEM, dict)          # False when run by hand
if not _TICKED:
    _MEM = {}


def warn_once(key, message, level="WARNING"):
    """Log when the message for `key` changes, not on every two-minute tick."""
    if _MEM.get(f"once:{key}") == message:
        return
    _MEM[f"once:{key}"] = message
    log(message, level=level)


def clear_once(key):
    _MEM.pop(f"once:{key}", None)

# Minutes either side of the sun event. Both zero = exactly sunset to sunrise.
SUNSET_OFFSET_MINUTES  = 0
SUNRISE_OFFSET_MINUTES = 0

_LOG_LEVELS = {"DEBUG": logging.DEBUG, "INFO": logging.INFO,
               "WARNING": logging.WARNING, "ERROR": logging.ERROR,
               "CRITICAL": logging.CRITICAL}


def _lvl(level):
    """indigo.server.log(level=...) wants an int; a STRING is silently ignored
    and the line logs as plain Info."""
    if isinstance(level, int):
        return level
    return _LOG_LEVELS.get(str(level).upper(), logging.INFO)


def log(message, level="INFO"):
    indigo.server.log(
        f"[{datetime.now().strftime('%H:%M:%S.%f')[:-3]}] [Drive Lights] {message}",
        level=_lvl(level))


def should_be_lit(now=None):
    """True between sunset and sunrise.

    Asked at 14:00, indigo.server.calculateSunset() returns TODAY's sunset
    (still ahead) and calculateSunrise() returns TOMORROW's — so a naive
    "after sunset AND before sunrise" test is false all afternoon and also
    false at 02:00, when sunset is tomorrow evening. Comparing against
    today's pair for the calendar day avoids that: dark is before this
    morning's sunrise, or after this evening's sunset.
    """
    now = now or datetime.now()
    today = now.date()
    sunrise = indigo.server.calculateSunrise(today) + timedelta(minutes=SUNRISE_OFFSET_MINUTES)
    sunset  = indigo.server.calculateSunset(today)  + timedelta(minutes=SUNSET_OFFSET_MINUTES)
    return now < sunrise or now >= sunset


def owner_plugin_running(device):
    """A stopped plugin swallows every action without raising. Anything that
    cannot be judged is allowed through — getPlugin() given an unknown id reads
    installed/enabled/running all False, indistinguishable from a real outage."""
    plugin_id = getattr(device, "pluginId", "") or ""
    if not plugin_id:
        return True
    try:
        plugin = indigo.server.getPlugin(plugin_id)
        return plugin.isRunning() if plugin.isInstalled() else True
    except Exception:
        return True


def usable(key, device_id):
    """The device, if it may be judged and commanded this tick, else None."""
    try:
        dev = indigo.devices[device_id]
    except Exception as e:
        warn_once(f"missing:{key}", f"{key} (id {device_id}) not found: {e}")
        return None
    clear_once(f"missing:{key}")
    if not dev.enabled:
        return None                    # disabled on purpose; states frozen
    if not owner_plugin_running(dev):
        return None                    # command would be swallowed
    if dev.states.get("onOffState") is None:
        warn_once(f"unreadable:{key}", f"{dev.name} has no readable onOffState \u2014 skipped")
        return None
    clear_once(f"unreadable:{key}")
    return dev


def christmas_window(now):
    """True from sunset until XMAS_OFF_HOUR, False otherwise, and None before the
    first night, when nothing Christmas is touched."""
    offset = timedelta(minutes=SUNSET_OFFSET_MINUTES)
    if now < indigo.server.calculateSunset(XMAS_FIRST_NIGHT) + offset:
        return None
    sunset = indigo.server.calculateSunset(now.date()) + offset
    return sunset <= now and now.hour < XMAS_OFF_HOUR


def reads_offline(dev):
    """True only when the plug's plugin says it cannot reach it (ShellyDirect's
    deviceOnline False, or the string "false"). A missing state is no evidence
    either way, so it counts as online and the plug is handled as before (v1.12)."""
    value = dev.states.get("deviceOnline")
    if value is None:
        return False
    return value is False or str(value).strip().lower() == "false"


def christmas_lights(now=None):
    """On from sunset until XMAS_OFF_HOUR, off the rest of the time. Returns the
    changes made, as a list.

    While the plug reads offline it is left alone, with one warning per outage. The
    first tick it is back sends what the window wants once, even if its last reading
    already matches, then it is commanded only on a mismatch as before (v1.12)."""
    lit = christmas_window(now or datetime.now())
    if lit is None:
        return []
    dev = usable("christmas_plug", XMAS_PLUG_ID)
    if dev is None:
        return []
    if reads_offline(dev):
        if not _MEM.get("xmas:plug_offline"):
            _MEM["xmas:plug_offline"] = True
            log(f"{dev.name} is not answering, so it will not be switched until it is back.",
                level="WARNING")
        return []
    if _MEM.pop("xmas:plug_offline", None):
        log(f"{dev.name} is answering again, so it is being put "
            f"{'on' if lit else 'off'} to match the time of day.")
        _MEM["xmas:plug_catch_up"] = True
    if not _MEM.get("xmas:plug_catch_up") and bool(dev.states.get("onOffState")) == lit:
        return []
    try:
        if lit:
            indigo.device.turnOn(dev)
        else:
            indigo.device.turnOff(dev)
    except Exception as e:
        warn_once("cmd:christmas_plug",
                  f"Could not turn {'on' if lit else 'off'} {dev.name}: {e}", level="ERROR")
        return []
    _MEM.pop("xmas:plug_catch_up", None)
    clear_once("cmd:christmas_plug")
    return [f"{dev.name} -> {'on' if lit else 'off'}"]


def christmas_season():
    """The Christmas plug, enabled, is what says it is Christmas."""
    try:
        return bool(indigo.devices[XMAS_PLUG_ID].enabled)
    except Exception:
        return False


def showing_fade_colour(dev):
    """True when the bulb reports the pure red, green or blue this script sends.
    A white, or a mixed colour somebody else chose, is not ours to undo."""
    if dev.states.get("colorMode") == "color_temp":
        return False
    try:
        levels = sorted(float(dev.states.get(k)) for k in
                        ("redLevel", "greenLevel", "blueLevel"))
    except (TypeError, ValueError):
        return False
    return levels[2] >= 90 and levels[1] <= 15


def _plugin_props(dev):
    try:
        return dev.globalProps.get(Z2M_PLUGIN_ID) or dev.pluginProps or {}
    except Exception:
        try:
            return dev.pluginProps or {}
        except Exception:
            return {}


TILE_RESCAN_SECONDS = 60    # when no tile was found, look through the devices again this soon


def _is_tile_for(tile, prefix):
    return (getattr(tile, "deviceTypeId", "") == "z2mCoordinator" and bool(tile.enabled)
            and str(_plugin_props(tile).get("mqtt_prefix") or "").strip() == prefix)


def _coordinator_tile(dev):
    """The coordinator tile of the zigbee2mqtt instance this light belongs to, or None.

    The tile's id is kept in _MEM, so a pass fetches one device. The full device list is read
    only to find the tile the first time, or again if the remembered one has gone (v1.9). When
    there is no tile, the list is not read again for TILE_RESCAN_SECONDS."""
    prefix = str(_plugin_props(dev).get("mqtt_prefix") or "zigbee2mqtt").strip()
    key = f"tile:{prefix}"
    tile_id = _MEM.get(key)
    if tile_id is not None:
        try:
            tile = indigo.devices[tile_id]
            if _is_tile_for(tile, prefix):
                return tile
        except Exception:
            pass
        _MEM.pop(key, None)
    now = time.monotonic()
    last_scan = _MEM.get(f"{key}:scanned")
    if last_scan is not None and now - last_scan < TILE_RESCAN_SECONDS:
        return None
    _MEM[f"{key}:scanned"] = now
    try:
        for tile in indigo.devices:
            if _is_tile_for(tile, prefix):
                _MEM[key] = tile.id
                _MEM.pop(f"{key}:scanned", None)
                return tile
    except Exception:
        return None
    return None


def link_problem(dev):
    """Why a command to this light would not be delivered right now, or "" when nothing says so.
    Reads only what the plugin publishes: the light's own errorState and availability, and its
    bridge's coordinator tile (the plugin's MQTT link, and the bridge's own status). An absent or
    unreadable value is no evidence either way, so it never blocks a send (v1.8)."""
    error = str(getattr(dev, "errorState", "") or "").strip()
    if error:
        return f"{dev.name} reports '{error}'"
    if str(dev.states.get("availability") or "").strip().lower() == "offline":
        return f"{dev.name} reads offline"
    tile = _coordinator_tile(dev)
    if tile is not None:
        if str(tile.states.get("mqttConnected")).strip().lower() == "false":
            return "the Zigbee2MQTT plugin has lost its MQTT link"
        status = str(tile.states.get("status") or "").strip().lower()
        if status == "offline":
            return "the zigbee2mqtt bridge reports offline"
        if status == "not answering":           # z2mbridge 2.20.7: no answer to its health check
            return "the zigbee2mqtt bridge is not answering"
    return ""


def _send_to_bulb(dev, payload):
    plugin = indigo.server.getPlugin(Z2M_PLUGIN_ID)
    plugin.executeAction("publishCustom", deviceId=dev.id,
                         props={"json_payload": json.dumps(payload)})


def note_pause(reason):
    """One warning per outage: the reason text can change part-way through one (the plugin marks
    the light 'bridge down' after the tile shows the link lost), so it is the outage that is
    remembered, not the text."""
    if _MEM.get("paused:fade_light"):
        return
    _MEM["paused:fade_light"] = True
    log(f"Christmas colour cycle paused, {reason}. It carries on when that clears.", level="WARNING")


def fade_wanted(now):
    return christmas_season() and christmas_window(now) is True


def send_colour(dev, step):
    colour = FADE_COLOURS[step % len(FADE_COLOURS)][1]
    _send_to_bulb(dev, {"state": "ON", "brightness": 254, "transition": FADE_SECONDS,
                        "color": {"hex": colour}})


def send_white(dev):
    """Put a lit bulb back to white. Returns True if it was sent."""
    if not dev.states.get("onOffState"):
        return False                      # a colour command would switch it on
    if link_problem(dev):
        return False                      # would not be delivered; a later tick tries again
    try:
        _send_to_bulb(dev, {"color_temp": WHITE_MIREDS, "transition": 5})
    except Exception as e:
        warn_once("cmd:fade_light", f"Could not put {dev.name} back to white: {e}",
                  level="ERROR")
        return False
    return True


def fade_loop(loop, clock=time.monotonic, now=datetime.now):
    """The background loop: one colour every FADE_SECONDS until told to stop,
    the ticks stop renewing it, or the fade is no longer wanted. A loop that was
    replaced says nothing; one that ends for itself leaves the bulb white."""
    stop = loop["stop"]
    due = clock()
    step = 0
    try:
        while not stop.is_set():
            if clock() - loop["renewed"] > FADE_LEASE or not fade_wanted(now()):
                break
            dev = usable("fade_light", FADE_LIGHT_ID)
            backoff = False
            if dev is not None:
                reason = link_problem(dev)
                if reason:
                    note_pause(reason)
                else:
                    _MEM.pop("paused:fade_light", None)
                    try:
                        send_colour(dev, step)
                        clear_once("cmd:fade_light")
                        doubt = link_problem(dev)
                        if doubt:                     # the plugin could not deliver it
                            note_pause(doubt)
                            backoff = True
                        else:
                            step += 1
                    except Exception as e:
                        warn_once("cmd:fade_light",
                                  f"Could not change the colour of {dev.name}: {e}", level="ERROR")
            if backoff:
                due = clock() + FADE_BACKOFF_SECONDS
            else:
                due = max(due + FADE_SECONDS, clock())
            stop.wait(due - clock())
        if not stop.is_set():
            _MEM.pop("paused:fade_light", None)   # this loop's outage ends with it (v1.10)
            dev = usable("fade_light", FADE_LIGHT_ID)
            if dev is not None and send_white(dev):
                log(f"Christmas lights: {dev.name} -> white")
    except Exception as e:                # the next tick starts a fresh loop
        warn_once("fade_loop", f"The colour cycle stopped: {e}", level="ERROR")


def start_fade_loop():
    _MEM.pop("paused:fade_light", None)   # a new loop warns afresh about a new outage (v1.10)
    loop = {"stop": threading.Event(), "renewed": time.monotonic(), "version": FADE_VERSION}
    loop["thread"] = threading.Thread(target=fade_loop, args=(loop,),
                                      name="xmas-fade", daemon=True)
    loop["thread"].start()
    return loop


def garage_fade(now=None):
    """Keep the colour cycle running during the Christmas hours. Outside them a
    bulb still showing one of its colours (left by a restart) is put back to
    white. Returns the changes worth logging."""
    wanted = fade_wanted(now or datetime.now())
    loop = _MEM.get("xmas:loop")
    alive = bool(loop) and loop["thread"].is_alive()
    dev = usable("fade_light", FADE_LIGHT_ID)
    if wanted:
        if alive and loop["version"] == FADE_VERSION:
            loop["renewed"] = time.monotonic()
            return []
        if alive:
            loop["stop"].set()
            loop["thread"].join(2)
        if dev is None or not _TICKED:
            return []
        _MEM["xmas:loop"] = start_fade_loop()
        return [f"{dev.name} -> green, red and blue cycle"]
    if alive:
        return []                         # the loop sees this itself within seconds
    _MEM.pop("xmas:loop", None)
    if dev is None or not showing_fade_colour(dev) or not send_white(dev):
        return []
    return [f"{dev.name} -> white"]


def apply(lit):
    """Bring every light to the wanted state. Commands only on a mismatch, so a
    2-minute tick does not spam the Zigbee mesh all night."""
    changed = []
    for key, device_id in DEVICE_IDS.items():
        dev = usable(key, device_id)
        if dev is None:
            continue
        is_on = bool(dev.states.get("onOffState"))
        bright = dev.states.get("brightnessLevel")
        if lit:
            # Also correct a light that is on but dimmed — being at 40% is as
            # wrong as being off when the whole point is full brightness.
            try:
                at_full = bright is not None and int(float(bright)) >= BRIGHTNESS - BRIGHTNESS_SLACK
            except (TypeError, ValueError):
                at_full = False
            if is_on and at_full:
                continue
            try:
                indigo.dimmer.setBrightness(dev, value=BRIGHTNESS)
                changed.append(f"{dev.name} -> {BRIGHTNESS}%")
                clear_once(f"cmd:{key}")
            except Exception as e:
                warn_once(f"cmd:{key}", f"Could not set {dev.name} to {BRIGHTNESS}%: {e}", level="ERROR")
        else:
            if not is_on:
                continue
            try:
                indigo.device.turnOff(dev)
                changed.append(f"{dev.name} -> off")
                clear_once(f"cmd:{key}")
            except Exception as e:
                warn_once(f"cmd:{key}", f"Could not turn off {dev.name}: {e}", level="ERROR")
    return changed


def _dahua_creds():
    """(user, password) from IndigoSecrets, loaded under its own module name.
    Per key, so a missing one does not blank the other."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("drive_lights_secrets", SECRETS_PATH)
    if not spec or not spec.loader:
        return "", ""
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return getattr(mod, "DAHUA_USER", ""), getattr(mod, "DAHUA_PASS", "")


def _http_get(url, user, password):
    """One digest-auth GET to the camera. Returns the body text."""
    import requests
    from requests.auth import HTTPDigestAuth
    r = requests.get(url, auth=HTTPDigestAuth(user, password), timeout=CAM_TIMEOUT_SECONDS)
    r.raise_for_status()
    return r.text


def _camera(key, device_id, label, want, now_ts):
    """Bring one camera's white lights to `want`. Returns a description of a
    change made, or None. Every lighting profile the camera lists is set, so it
    does not matter which one its day/night setting has it using (the Garage
    camera runs VideoInMode 3, the other two 0)."""
    if (_MEM.get(f"cam:{key}:mode") == want
            and now_ts - _MEM.get(f"cam:{key}:checked", 0) < CAM_RECHECK_SECONDS):
        return None
    if now_ts < _MEM.get(f"cam:{key}:retry_after", 0):
        return None
    try:
        address = (indigo.devices[device_id].address or "").strip()
    except Exception as e:
        warn_once(f"cam:{key}", f"{label} camera device (id {device_id}) not found: {e}")
        return None
    if not address:
        warn_once(f"cam:{key}", f"{label} camera device has no address, so its lights cannot be set")
        return None
    try:
        user, password = _dahua_creds()
    except Exception as e:
        warn_once(f"cam:{key}", f"Could not read the Dahua login from IndigoSecrets: {e}", level="ERROR")
        return None
    if not user or not password:
        warn_once(f"cam:{key}", "DAHUA_USER or DAHUA_PASS is missing from IndigoSecrets.py, "
                                f"so the {label} camera lights cannot be set", level="ERROR")
        return None
    base = f"http://{address}/cgi-bin/configManager.cgi"
    try:
        body = _http_get(f"{base}?action=getConfig&name=Lighting_V2", user, password)
        modes = {}
        for line in body.splitlines():
            m = CAM_MODE_RE.match(line.strip())
            if m:
                modes[m.group(1)] = m.group(2).strip()
        if CAM_MODE_KEY not in modes:
            raise ValueError(f"{CAM_MODE_KEY} not in the camera's reply")
        wrong = [k for k, v in modes.items() if v != want]
        change = None
        if wrong:
            # One request. The camera applies all of it or none of it.
            query = "&".join(f"{k}={want}" for k in wrong)
            reply = _http_get(f"{base}?action=setConfig&{query}", user, password)
            if reply.strip() != "OK":
                raise ValueError(f"camera answered '{reply.strip()[:40]}' to the change")
            change = (f"{label} camera lights {modes[CAM_MODE_KEY]} -> {want}"
                      if modes[CAM_MODE_KEY] != want
                      else f"{label} camera lights -> {want} ({len(wrong)} other lighting profiles)")
    except Exception as e:
        _MEM[f"cam:{key}:retry_after"] = now_ts + CAM_RETRY_SECONDS
        warn_once(f"cam:{key}", f"Could not set the {label} camera lights to {want}: {e}", level="ERROR")
        return None
    _MEM[f"cam:{key}:mode"] = want
    _MEM[f"cam:{key}:checked"] = now_ts
    _MEM.pop(f"cam:{key}:retry_after", None)
    clear_once(f"cam:{key}")
    return change


def camera_lights(lit, now_ts=None):
    """Every camera's white lights: Manual (on) when dark, Off in daylight.

    Returns the changes made, as a list. A camera is only asked when the wanted
    mode differs from the last one confirmed, or the last check is
    CAM_RECHECK_SECONDS old, so a two-minute tick is not an HTTP call. One
    camera failing does not stop the others."""
    now_ts = now_ts if now_ts is not None else time.time()
    want = CAM_MODE_DARK if lit else CAM_MODE_LIGHT
    changes = []
    for key, (device_id, label) in CAMERAS.items():
        try:
            change = _camera(key, device_id, label, want, now_ts)
        except Exception as e:                    # never let one camera stop the tick
            warn_once(f"cam:{key}", f"{label} camera lights check failed: {e}", level="ERROR")
            change = None
        if change:
            changes.append(change)
    return changes


def main():
    lit = should_be_lit()
    changed = apply(lit)
    changed.extend(camera_lights(lit))
    if changed:
        log(f"{'Sunset' if lit else 'Sunrise'} state applied: {', '.join(changed)}")
    christmas = christmas_lights() + garage_fade()
    if christmas:
        log(f"Christmas lights: {', '.join(christmas)}")


main()
