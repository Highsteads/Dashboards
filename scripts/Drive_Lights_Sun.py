#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    Drive_Lights_Sun.py
# Description: The outside lights. The Garage Light and the Front Door Light are on at
#              100% from sunset to sunrise and off by day. The Back Door Light goes by
#              Lux_Level: 30% when it is dark, 100% for movement, off in daylight. The
#              cameras' own white lights go with the sun, and at Christmas so do the
#              garage's Christmas lights and colours. One script owns them all; it
#              replaced seven separate pieces of automation.
#
#              The FILE is still called Drive_Lights_Sun because that is the name its
#              runners look for: Script Ticker, and the Dashboards plugin while Script
#              Ticker is stopped. Only the drive lights were here at the start.
# Author:      CliveS & Claude Fable 5.1, Claude Opus 5.5, Claude Sonnet 5.5, Claude Opus 5.6
# Date:        22-12-2026 19:14
# Version:     1.17
#
# v1.17 (22-12-2026): the Christmas lights have a last night, 6 January 2027 (XMAS_LAST_NIGHT).
#   They end at 10pm that night, the next day still switches off a plug and whitens a bulb
#   that were out of reach at 10pm, and after that neither is touched. In a December whose
#   nights have not been set, one line says so. A slip in IndigoSecrets.py is one ERROR with
#   the kind of error and its line number, where it used to log Python's own words, once for
#   each camera: those can name a password.
#   From sunset to sunrise the Back Door Light is lit even if Lux_Level says it is day. Its
#   motion sensor is not believed while it is not answering, or once it has read movement for
#   30 minutes without a break. A light that does not obey is still told every two minutes,
#   but the log claims it once, warns after five tries and says when it obeys. The line for a
#   change begins "Outside lights:", not "Day state applied:". The colour cycle is announced
#   once an evening, and one that stops on an error is started again after 10 minutes. The
#   camera login is read once a run, a camera whose device is disabled is left alone, and
#   DahuaEvents' word on a login counts only while it is running. An unforeseen fault in one
#   part of a run no longer stops the parts after it.
#
# v1.16 (14-12-2026): the dim level is 30% (was 20%).
#
# v1.15 (14-12-2026): the Back Door Light stays full for 2 minutes from each movement
#   ("Back Door 2 Minute Timer", restarted by the motion trigger), and longer while the
#   sensor is still on.
#
# v1.14 (14-12-2026, CliveS & Claude Sonnet 5.5): the Back Door Light now has a motion
#   sensor under the eaves ("Back Door Motion"). It follows Lux_Level instead of the sun:
#   off in daylight, 20% when dark, 100% while the sensor sees movement. Two triggers
#   ("Back Door Motion Full Brightness" and "Back Door Motion Cleared Dim") act on the
#   sensor at once; this script holds the same rule every tick. If Lux_Level cannot be
#   read, sunset to sunrise decides.
#
# v1.13 (08-12-2026, four-plugin deep review S3): a camera whose lights cannot be set is
#   reported once per outage in a fixed sentence by kind (not answering, refusing the
#   login, or a reply that could not be understood), with no address or URL in it, and
#   one line when it answers again; the raw error text goes to DEBUG, which is off unless
#   DEBUG_LOGGING is set (it used to log a fresh ERROR every 5 minutes, because each
#   error text carried a new object address). A refused login (HTTP 401), or a camera
#   whose DahuaEvents device reads loginRefused, is held for 30 minutes, the same as
#   DahuaEvents' own login hold, instead of being tried every 5 minutes. A camera request
#   waits 2 s to connect and 5 s for the reply, and after one camera fails to answer the
#   others are left until the next run, so a run is not held up by each in turn. The
#   colour loop sends white only when it ended because the colour hours are over, not
#   when its lease ran out (two loops after a handover from Dashboards flashed white).
#   Audit follow-ups in the same release (S3b, S3c): cameras in trouble take turns, the
#   one asked longest ago first, so two dead cameras cannot keep a third that has come
#   back from being asked. A loginRefused state from DahuaEvents holds the camera 30
#   minutes once per spell of that state, then it is asked anyway (DahuaEvents can show
#   a stale refusal after a password fix until it restarts), so an ask that then fails
#   another way does not bring the hold back and the warning stays put; a real refusal
#   (HTTP 401) holds it again, about two logins an hour at most, and a login that works
#   means the state is ignored until it changes. The warning for DahuaEvents' refusal
#   says to restart DahuaEvents if the password has been corrected; the one for a
#   refusal this script saw says to correct DAHUA_USER or DAHUA_PASS. The odd-reply
#   error says plainly what came back ("the camera answered HTTP 403", or "the reply
#   could not be read" and the error's class name).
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
# the old one is possible from here. This is ticked every 2 minutes by Script
# Ticker, or by the Dashboards plugin while Script Ticker is stopped.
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
import traceback
from datetime import date, datetime, timedelta

# ======================================
# CONFIGURATION
# ======================================
DEVICE_IDS = {
    "garage_light"     : 1641214619,   # "Garage Light"      (Hue A60, z2m)
    "front_door_light" : 1791262116,   # "Front Door Light"  (Hue A60, z2m)
    "back_door_light"  : 10602184,     # "Back Door Light"   (z2mLight, added 09-09-2026)
}

# The outdoor Christmas LEDs (v1.5): sunset to 10pm only, between two dates set each winter.
XMAS_PLUG_ID     = 1314649474             # "Garage Christmas Lights Plug" (ShellyDirect)
XMAS_OFF_HOUR    = 22                     # off at 10pm
XMAS_FIRST_NIGHT = date(2026, 12, 2)      # not touched before this day's sunset
XMAS_LAST_NIGHT  = date(2027, 1, 6)       # the last evening they light (CliveS, 22-12-2026); None: no end

# The colour cycle (v1.7), on the Garage Light while the Christmas plug is
# enabled and in its hours.
FADE_LIGHT_ID    = 1641214619             # "Garage Light"
FADE_COLOURS     = (("green", "#00FF00"), ("red", "#FF0000"), ("blue", "#0000FF"))
FADE_SECONDS     = 5                      # one colour every 5 s, blending all the way
FADE_BACKOFF_SECONDS = 60                 # wait this long after a send the plugin could not deliver
FADE_LEASE       = 300                    # the loop stops this long after the last tick
FADE_RETRY_SECONDS = 600                  # a loop that stopped on an error is not started again before this (v1.17)
FADE_VERSION     = "1.17"                  # keep equal to the header Version: a change replaces a running loop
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
CAM_LOGIN_HOLD_SECONDS = 1800            # after a refused login: DahuaEvents' own login hold (v1.13)
CAM_TIMEOUT_SECONDS   = (2, 5)           # (connect, read) seconds (v1.13)
SECRETS_PATH          = "/Library/Application Support/Perceptive Automation/IndigoSecrets.py"

BRIGHTNESS = 100        # per CliveS: full brightness, not a dimmed level
BRIGHTNESS_SLACK = 2    # a bulb reporting 98-99% after a 100% command is AT 100%
WARN_AFTER_TRIES = 5    # of the lights that did obey in the end, the slowest took five (v1.17)

# The Back Door Light (v1.14): dim when dark, full while the sensor sees movement.
MOTION_LIGHT_KEY    = "back_door_light"
MOTION_SENSOR_ID    = 782032607        # "Back Door Motion" (Third Reality PIR, z2m)
HOLD_TIMER_ID       = 180723711        # "Back Door 2 Minute Timer" (Timers and Pesters)
LUX_LEVEL_VAR_ID    = 241032502        # "Lux_Level": "true" is daylight, "false" is dark
DIM_BRIGHTNESS      = 30
MOTION_LONGEST_SECONDS = 1800          # one spell of movement longer than this is a stuck sensor (v1.17)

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


DEBUG_LOGGING = False   # a DEBUG line reaches the event log like any other, so it is held here


def log(message, level="INFO"):
    if _lvl(level) < logging.INFO and not DEBUG_LOGGING:
        return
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
        warn_once(f"unreadable:{key}", f"{dev.name} has no readable onOffState, so it is skipped")
        return None
    clear_once(f"unreadable:{key}")
    return dev


def christmas_window(now):
    """True from sunset until XMAS_OFF_HOUR, False otherwise, and None before the
    first night and once the season is over, when nothing Christmas is touched.

    The day after the last night is False all day, not None: a plug or bulb that was
    offline at 10pm is then still switched off and put back to white (v1.17)."""
    offset = timedelta(minutes=SUNSET_OFFSET_MINUTES)
    if now < indigo.server.calculateSunset(XMAS_FIRST_NIGHT) + offset:
        return None
    if XMAS_LAST_NIGHT is not None and now.date() > XMAS_LAST_NIGHT:
        return False if now.date() == XMAS_LAST_NIGHT + timedelta(days=1) else None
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
    now = now or datetime.now()
    lit = christmas_window(now)
    if lit is None:
        if now.month == 12 and XMAS_LAST_NIGHT is not None and now.date() > XMAS_LAST_NIGHT:
            warn_once("christmas_dates",        # or all there is to see is lights that stay off
                      f"The Christmas lights will not come on this winter: their last night was "
                      f"{XMAS_LAST_NIGHT.day} {XMAS_LAST_NIGHT:%B %Y}. If they are wanted, set "
                      f"XMAS_FIRST_NIGHT and XMAS_LAST_NIGHT in Drive_Lights_Sun.py.", level="INFO")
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
    replaced says nothing. One that ends because the fade is no longer wanted
    leaves the bulb white; one whose lease ran out leaves it alone (v1.13), as
    another host's loop may be running it, and garage_fade whitens a leftover
    colour on a later tick once the hours are over."""
    stop = loop["stop"]
    due = clock()
    step = 0
    ended = ""
    try:
        while not stop.is_set():
            if not fade_wanted(now()):
                ended = "not wanted"
                break
            if clock() - loop["renewed"] > FADE_LEASE:
                ended = "lease"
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
                            clear_once("fade_loop")
                            if _MEM.pop("xmas:loop_died", None) is not None:
                                log("The colour cycle is going again.")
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
            if ended == "not wanted":
                dev = usable("fade_light", FADE_LIGHT_ID)
                if dev is not None and send_white(dev):
                    log(f"Christmas lights: {dev.name} -> white")
    except Exception as e:                # garage_fade starts a fresh loop in a while
        _MEM["xmas:loop_died"] = clock()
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
    white, but not before the first night or once the season is over (v1.17), when a
    colour is somebody else's. Returns the changes worth logging."""
    now = now or datetime.now()
    if christmas_window(now) is None:
        return []
    wanted = fade_wanted(now)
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
        died = _MEM.get("xmas:loop_died")
        if died is not None and time.monotonic() - died < FADE_RETRY_SECONDS:
            return []                     # or one that dies at once is started every two minutes
        _MEM["xmas:loop"] = start_fade_loop()
        if _MEM.get("xmas:announced") == now.date():
            return []                     # said once an evening
        _MEM["xmas:announced"] = now.date()
        return [f"{dev.name} -> green, red and blue cycle"]
    if alive:
        return []                         # the loop sees this itself within seconds
    _MEM.pop("xmas:loop", None)
    if dev is None or not showing_fade_colour(dev) or not send_white(dev):
        return []
    return [f"{dev.name} -> white"]


def is_dark(lit):
    """Dark from sunset to sunrise (`lit`) whatever Lux_Level says: one that says day at
    night is one nobody is writing, as while Script Ticker is stopped (v1.17). By day
    Lux_Level decides, and if it cannot be read it is light."""
    try:
        value = str(indigo.variables[LUX_LEVEL_VAR_ID].value).strip().lower()
    except Exception as e:
        warn_once("lux", f"Lux_Level could not be read, using sunset and sunrise: {e}")
        return lit
    if value not in ("true", "false"):
        warn_once("lux", f"Lux_Level reads '{value}', using sunset and sunrise")
        return lit
    clear_once("lux")
    return lit or value == "false"


def hold_running():
    """True while the 2-minute timer restarted by each movement is still counting."""
    try:
        timer = indigo.devices[HOLD_TIMER_ID]
    except Exception as e:
        warn_once("missing:hold_timer", f"Back door hold timer not found: {e}")
        return False
    clear_once("missing:hold_timer")
    if not timer.enabled or not owner_plugin_running(timer):
        return False                   # a frozen "active" must not hold the light up
    return str(timer.states.get("timerStatus.active")).lower() == "true"


def sees_movement():
    """True while the back door sensor reads movement and can be believed. A sensor that
    cannot be judged counts as no movement, and so does one whose last word was movement
    before its battery died: it is not answering, or, as zigbee2mqtt takes 25 hours to say
    so, it has read movement for MOTION_LONGEST_SECONDS without a break. That is timed from
    the run that first saw it, because lastChanged moves on any state write (v1.17)."""
    sensor = usable("back_door_motion", MOTION_SENSOR_ID)
    if sensor is None or not sensor.states.get("onOffState"):
        _MEM.pop("motion:since", None)
        clear_once("motion")
        return False
    now = time.monotonic()
    doubt = link_problem(sensor)
    if not doubt and now - _MEM.setdefault("motion:since", now) > MOTION_LONGEST_SECONDS:
        doubt = (f"{sensor.name} has read movement for over {MOTION_LONGEST_SECONDS // 60} minutes "
                 f"without a break, so its battery may be flat")
    if doubt:
        warn_once("motion", f"Movement at the back door is not believed: {doubt}.")
        return False
    clear_once("motion")
    return True


def motion_level(lit):
    """The brightness the motion-sensor light should be at; 0 is off."""
    if not is_dark(lit):
        _MEM.pop("motion:since", None)     # not looked at by day, so timed afresh each night
        return 0
    return BRIGHTNESS if sees_movement() or hold_running() else DIM_BRIGHTNESS


def reads(what):
    return "off" if what == "off" else f"at {what}"


def told(key, dev, what):
    """Count a command just sent, and return what to log for it. Sent is not obeyed: a light
    is told again on every run until it is right, but each level is claimed once, with one
    warning when WARN_AFTER_TRIES commands have not done it (v1.17)."""
    spell = _MEM.setdefault(f"tries:{key}", {"sent": 0, "claimed": []})
    if spell["sent"] == WARN_AFTER_TRIES:
        log(f"{dev.name} is still not {reads(what)} after {WARN_AFTER_TRIES} tries: "
            f"{link_problem(dev) or 'nothing says why'}. It is told again every two minutes.",
            level="WARNING")
    spell["sent"] += 1
    spell["last"] = what
    if what in spell["claimed"]:
        return []
    spell["claimed"].append(what)
    return [f"{dev.name} -> {what}"]


def is_right(key, dev, what):
    """The light reads as wanted, so its count ends, with a line if it took more than one
    try. No line when it was told something else last: then it is what is wanted that has
    changed, not the light, which may still be dead."""
    spell = _MEM.pop(f"tries:{key}", None)
    if spell and spell["sent"] > 1 and spell["last"] == what:
        log(f"{dev.name} is {reads(what)} now, after {spell['sent']} tries.")


def shows(dev, what):
    """True if the light reads as it was told: "off", or on at a level such as "30%"."""
    is_on = bool(dev.states.get("onOffState"))
    if what == "off":
        return not is_on
    try:
        return is_on and abs(int(float(dev.states.get("brightnessLevel"))) - int(what[:-1])) <= BRIGHTNESS_SLACK
    except (TypeError, ValueError):
        return False


def new_wish(key, dev, what):
    """End the count of a light that did as it was last told and is now wanted otherwise. If the
    count ran on, one that obeyed every time would be said to have needed several tries (v1.17)."""
    spell = _MEM.get(f"tries:{key}")
    if spell and spell["last"] != what and shows(dev, spell["last"]):
        is_right(key, dev, spell["last"])


def apply(lit):
    """Bring every light to the wanted state. Commands only on a mismatch, so a
    2-minute tick does not spam the Zigbee mesh all night."""
    changed = []
    for key, device_id in DEVICE_IDS.items():
        dev = usable(key, device_id)
        if dev is None:
            _MEM.pop(f"tries:{key}", None)
            continue
        if key == MOTION_LIGHT_KEY:
            level = motion_level(lit)
        else:
            level = BRIGHTNESS if lit else 0
        is_on = bool(dev.states.get("onOffState"))
        bright = dev.states.get("brightnessLevel")
        new_wish(key, dev, f"{level}%" if level else "off")
        if level:
            # Also correct a light that is on at the wrong level.
            try:
                at_level = bright is not None and abs(int(float(bright)) - level) <= BRIGHTNESS_SLACK
            except (TypeError, ValueError):
                at_level = False
            if is_on and at_level:
                is_right(key, dev, f"{level}%")
                continue
            try:
                indigo.dimmer.setBrightness(dev, value=level)
                changed.extend(told(key, dev, f"{level}%"))
                clear_once(f"cmd:{key}")
            except Exception as e:
                warn_once(f"cmd:{key}", f"Could not set {dev.name} to {level}%: {e}", level="ERROR")
        else:
            if not is_on:
                is_right(key, dev, "off")
                continue
            try:
                indigo.device.turnOff(dev)
                changed.extend(told(key, dev, "off"))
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


def settings_fault(e):
    """Where reading IndigoSecrets.py went wrong, as "SyntaxError at line 12". Never the
    error's own words: Python quotes the faulty line, or names a password that has lost
    its quotes (v1.17)."""
    line = getattr(e, "lineno", None)
    for frame, lineno in traceback.walk_tb(e.__traceback__):
        if frame.f_code.co_filename.endswith("IndigoSecrets.py"):
            line = lineno
    return type(e).__name__ + (f" at line {line}" if line else "")


def camera_login(run, now_ts):
    """The cameras' login as (user, password), or None when there is none to use. It is read
    once a run and kept in `run`. A fault in the file is one fault, not one for each camera,
    and the file is then left for CAM_RETRY_SECONDS before it is read again (v1.17)."""
    if "login" in run:
        return run["login"]
    run["login"] = None
    if now_ts < _MEM.get("cam:login_retry_after", 0):
        return None
    try:
        login = _dahua_creds()
        fault = "" if all(login) else "DAHUA_USER or DAHUA_PASS is missing from IndigoSecrets.py"
    except Exception as e:
        fault = f"IndigoSecrets.py could not be read ({settings_fault(e)})"
    if fault:
        _MEM["cam:login_retry_after"] = now_ts + CAM_RETRY_SECONDS
        warn_once("settings", f"{fault}, so the camera lights cannot be set until it is put right.",
                  level="ERROR")
        return None
    clear_once("settings")
    run["login"] = login
    return login


class CameraLoginRefused(Exception):
    """The camera answered HTTP 401 to the Dahua login (v1.13)."""


def _http_get(url, user, password):
    """One digest-auth GET to the camera. Returns the body text."""
    import requests
    from requests.auth import HTTPDigestAuth
    r = requests.get(url, auth=HTTPDigestAuth(user, password), timeout=CAM_TIMEOUT_SECONDS)
    if r.status_code == 401:
        raise CameraLoginRefused("HTTP 401")
    r.raise_for_status()
    return r.text


# What went wrong with a camera request, by kind, as the end of a sentence that starts
# "The <label> camera ". Fixed text, so one outage is said once whatever the error's own
# words, and no address or URL reaches the event log (v1.13).
CAM_FAULTS = {
    "no answer": ("is not answering, so its lights cannot be set. It is tried again "
                  "every 5 minutes.", "WARNING"),
    "refused":   ("is refusing the Dahua login, so its lights cannot be set. Correct "
                  "DAHUA_USER or DAHUA_PASS in IndigoSecrets.py and restart the DahuaEvents "
                  "plugin. It is tried again in 30 minutes, so as not to lock the account.",
                  "WARNING"),
    # DahuaEvents' own report, not a refusal this script saw: the password may already be
    # right and DahuaEvents only showing its login from before the fix (S3c).
    "dahua refused": ("refused its login to DahuaEvents, so this script leaves its lights "
                      "for 30 minutes before trying it. If the password in IndigoSecrets.py "
                      "has been corrected, restart the DahuaEvents plugin.", "WARNING"),
    "odd reply": ("gave a reply this script could not understand ({cause}), so its lights "
                  "cannot be set. It is tried again every 5 minutes.", "ERROR"),
}
_NO_ANSWER_NAMES = {"ConnectionError", "Timeout", "TimeoutError", "timeout"}


def camera_fault(e):
    """The kind of a camera request failure: "refused", "no answer" or "odd reply".
    Read from the exception's class names, so requests need not be imported here:
    its ConnectionError and Timeout (and Python's own) are no answer, any other
    requests error (an HTTP error status, a broken reply) is an odd reply, and a
    plain socket error is no answer."""
    if isinstance(e, CameraLoginRefused):
        return "refused"
    names = {c.__name__ for c in type(e).__mro__}
    if names & _NO_ANSWER_NAMES:
        return "no answer"
    if "RequestException" in names:
        return "odd reply"
    if isinstance(e, OSError):
        return "no answer"
    return "odd reply"


def fault_cause(e):
    """A short, fixed cause for an odd reply, in plain words: "the camera answered HTTP
    403" when it gave a status, else "the reply could not be read: <error class>".
    Never the URL, address or login (S3b, worded S3c)."""
    status = getattr(getattr(e, "response", None), "status_code", None)
    if isinstance(status, int):
        return f"the camera answered HTTP {status}"
    return f"the reply could not be read: {type(e).__name__}"


def _camera_failed(key, label, kind, now_ts, cause=""):
    """Hold the camera and say so once per outage of this kind."""
    hold = CAM_LOGIN_HOLD_SECONDS if kind in ("refused", "dahua refused") else CAM_RETRY_SECONDS
    _MEM[f"cam:{key}:retry_after"] = now_ts + hold
    _MEM[f"cam:{key}:fault"] = kind
    sentence, level = CAM_FAULTS[kind]
    if kind == "odd reply":
        sentence = sentence.format(cause=cause or "no cause given")
    warn_once(f"cam:{key}", f"The {label} camera {sentence}", level=level)


def _login_refused_by_plugin(cam_dev):
    """True only when the camera's DahuaEvents device reads streamState loginRefused.
    An absent or unreadable state is no evidence either way (v1.13), and nor is one left
    standing by a DahuaEvents that is not running (v1.17)."""
    if not owner_plugin_running(cam_dev):
        return False
    try:
        return str(cam_dev.states.get("streamState") or "").strip() == "loginRefused"
    except Exception:
        return False


def _camera(key, device_id, label, want, now_ts, run):
    """Bring one camera's white lights to `want`. Returns a description of a
    change made, or None. Every lighting profile the camera lists is set, so it
    does not matter which one its day/night setting has it using (the Garage
    camera runs VideoInMode 3, the other two 0).

    `run` is this run's own record: a camera that does not answer sets
    run["no_answer"], and camera_lights then leaves the rest until the next
    run (v1.13). It also holds the login, read once for all of them (v1.17)."""
    if (_MEM.get(f"cam:{key}:mode") == want
            and now_ts - _MEM.get(f"cam:{key}:checked", 0) < CAM_RECHECK_SECONDS):
        return None
    if now_ts < _MEM.get(f"cam:{key}:retry_after", 0):
        return None
    try:
        cam_dev = indigo.devices[device_id]
        address = (cam_dev.address or "").strip()
    except Exception as e:
        warn_once(f"cam:{key}", f"{label} camera device (id {device_id}) not found: {e}")
        return None
    if not cam_dev.enabled:
        warn_once(f"cam:{key}", f"The {label} camera's device is disabled, so its lights are left "
                                f"as they are.", level="INFO")
        return None
    # DahuaEvents' loginRefused holds the camera for CAM_LOGIN_HOLD_SECONDS, then it is
    # asked once anyway: DahuaEvents keeps its login from its own start and keeps the
    # state while stopped, so after a password fix the state can stay stale. A refused
    # ask holds it again (about two logins an hour at most); a login that works marks
    # the state stale until it changes (S3b). The hold is taken once per spell of the
    # state reading loginRefused (S3c): an ask that then fails another way must not
    # bring the hold back, or the warning flips between two texts every half hour.
    plugin_refused = _login_refused_by_plugin(cam_dev)
    if not plugin_refused:
        _MEM.pop(f"cam:{key}:plugin_refusal_stale", None)
        _MEM.pop(f"cam:{key}:plugin_refusal_held", None)
    elif (not _MEM.get(f"cam:{key}:plugin_refusal_stale")
          and not _MEM.get(f"cam:{key}:plugin_refusal_held")
          and _MEM.get(f"cam:{key}:fault") != "refused"):
        _MEM[f"cam:{key}:plugin_refusal_held"] = True
        _camera_failed(key, label, "dahua refused", now_ts)
        return None
    if not address:
        warn_once(f"cam:{key}", f"{label} camera device has no address, so its lights cannot be set")
        return None
    login = camera_login(run, now_ts)
    if login is None:
        return None
    user, password = login
    base = f"http://{address}/cgi-bin/configManager.cgi"
    _MEM[f"cam:{key}:tried"] = now_ts           # for the fair order in camera_lights (S3b)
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
        kind = camera_fault(e)
        log(f"{label} camera lights to {want} failed ({kind}): {type(e).__name__}: {e}",
            level="DEBUG")
        _camera_failed(key, label, kind, now_ts, fault_cause(e))
        if kind == "no answer":
            run["no_answer"] = True
        return None
    _MEM[f"cam:{key}:mode"] = want
    _MEM[f"cam:{key}:checked"] = now_ts
    _MEM.pop(f"cam:{key}:retry_after", None)
    clear_once(f"cam:{key}")
    if plugin_refused:
        _MEM[f"cam:{key}:plugin_refusal_stale"] = True
    if _MEM.pop(f"cam:{key}:fault", None):
        log(f"The {label} camera is answering again, so its lights are set to {want}.")
    return change


def camera_lights(lit, now_ts=None):
    """Every camera's white lights: Manual (on) when dark, Off in daylight.

    Returns the changes made, as a list. A camera is only asked when the wanted
    mode differs from the last one confirmed, or the last check is
    CAM_RECHECK_SECONDS old, so a two-minute tick is not an HTTP call. One
    camera failing does not stop the others, but once one has not answered the
    rest wait for the next run, with their own retry times untouched, so one
    run is not held up by each camera's timeout in turn. A camera already in
    trouble is asked after the healthy ones, so it can never keep them waiting
    (v1.13), and cameras in trouble take turns, the one asked longest ago first,
    so a dead camera cannot keep one that has come back from being asked (S3b)."""
    now_ts = now_ts if now_ts is not None else time.time()
    want = CAM_MODE_DARK if lit else CAM_MODE_LIGHT
    changes = []
    run = {}
    def turn(item):
        key = item[0]
        if not _MEM.get(f"cam:{key}:fault"):
            return (0, 0)
        return (1, _MEM.get(f"cam:{key}:tried", 0))
    order = sorted(CAMERAS.items(), key=turn)
    for key, (device_id, label) in order:
        if run.get("no_answer"):
            break
        try:
            change = _camera(key, device_id, label, want, now_ts, run)
        except Exception as e:                    # never let one camera stop the tick
            warn_once(f"cam:{key}", f"{label} camera lights check failed: {e}", level="ERROR")
            change = None
        if change:
            changes.append(change)
    return changes


def main():
    """One run. A fault nobody foresaw in one part does not stop the others. It is raised
    once they have had their turn, because the runner says what failed and where, once, and
    says it louder if it goes on (v1.17)."""
    faults = []

    def part(step, *args):
        try:
            return step(*args)
        except Exception as e:
            faults.append(e)
            return []

    lit = should_be_lit()
    changed = part(apply, lit) + part(camera_lights, lit)
    if changed:
        log(f"Outside lights: {', '.join(changed)}")
    christmas = part(christmas_lights) + part(garage_fade)
    if christmas:
        log(f"Christmas lights: {', '.join(christmas)}")
    if faults:
        raise faults[0]


main()
