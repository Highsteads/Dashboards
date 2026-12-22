#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    FP300_Config_Watch.py
# Description: Hourly watch on the Aqara FP300 presence sensors' device-side
#              configuration. These settings live on the sensor, not in Indigo,
#              and a battery pull or button reset silently returns them to the
#              firmware defaults — which is exactly what happened on 06-07-2026,
#              when ai_sensitivity_adaptive went back ON on both Bedroom 1
#              sensors and stayed wrong for four weeks. Adaptive sensitivity
#              re-learns a motionless sleeper as background, so presence
#              fragments through the night.
#              The watch compares the live states against the intended values,
#              warns when they drift, and re-asserts them over MQTT. An FP300 is
#              a sleepy battery device: z2m does not reliably queue a write for
#              one, so the re-assert only fires while the sensor reports
#              presence. Each run looks once and nothing waits for the next
#              visit, so a setting goes back at the first hourly check that
#              finds somebody in the room. For a room used only briefly that
#              can be days. It also watches powerOutageCount, which goes up when
#              a sensor restarts and may have lost its settings.
# Author:      CliveS & Claude Fable 5.1, Claude Opus 5.5, Claude Opus 5.6, Claude Sonnet 5.5
# Date:        22-12-2026 18:37
# Version:     1.19
#
# v1.19 (22-12-2026, scripts review): it now holds two more settings. All twelve use radar and
#   motion together (CliveS; the en suite had been on radar only since 22-10-2026), and both kitchen
#   and both bathroom sensors keep the shortened radar range they had that day.
#   (1) A slip in IndigoSecrets.py (a missing quote) no longer stops it: the sensors are still
#   checked, nothing can be written, and one ERROR a run gives the kind of error and its line, never
#   the file's own words. (2) A pin that cannot be used no longer costs the sensors after it their
#   settings (one name was used for two things). A sensor's own settings (EXTRA_DESIRED) beat the
#   general lists. (3) A sensor's fault that goes on is said once a day, not at every run; a broker
#   that cannot be reached or does not take a write is still said at every try. A write, a restart
#   and a sensor that is right again are said in a quiet run too. (4) The 36-hour line gives the real
#   reason nothing has gone, and a setting that goes wrong later has its own date and count. (5) A
#   rise in the outage count is called a restart, not a reset, and settings found wrong within three
#   days of it are said beside it. (6) With Zigbee2MQTT Bridge stopped it says so once and waits; old
#   readings passed as right. (7) Under Script Ticker a failure is raised, so the ticker can report
#   it. (8) The header, the "asleep" line and the "not watched" warning say what is true.
# v1.18 (21-12-2026, CliveS): high motion sensitivity joins STANDARD_DESIRED, so all twelve
#   hold it (the utility room, bathroom basin, bathroom cupboard and en suite were medium).
# v1.17 (21-12-2026, CliveS): the bathroom basin, bathroom cupboard, en suite and both
#   bedroom sensors join PIR_SENSOR_IDS, so all twelve hold the 10-second motion check.
# v1.16 (21-12-2026, CliveS: "Turn AI adaptive off on all sensors and keep it standard across
#   all of them"): every FP300 in the house holds AI adaptive sensitivity off (ALL_SENSOR_IDS,
#   STANDARD_DESIRED). It learns a still person as background and drops them after an hour or
#   two; off, the bedroom headboard sensor went from 76% to 91% of the night held. The bathroom
#   and en suite sensors are watched from now on, for this only. A setting a sensor gets from
#   two lists is checked once.
# v1.15 (21-12-2026, CliveS): the motion (PIR) check of the dining, kitchen, utility room and
#   living room FP300s is 10 seconds, not the factory 30, so a room reads empty sooner after
#   it is left (PIR_SENSOR_IDS, PIR_DESIRED), and the dining sensor's radar stops at 4 m, its
#   door (EXTRA_DESIRED). The kitchen sensors are watched from now on, for this setting only.
#   Their other presence settings stay at the factory values.
# v1.14 (20-12-2026): the Dining Room Presence Sensor (1570416666, an FP300 fitted 20-12-2026
#   in place of the FP1) joins TEMP_SENSOR_IDS, so it reports temperature and humidity every
#   10 minutes like the others.
# v1.13 (19-12-2026): the Utility Room Presence Sensor (1375665397, fitted 19-12-2026) joins
#   TEMP_SENSOR_IDS, so it reports temperature and humidity every 10 minutes like the others.
#   Its presence settings stay at the factory values, as the kitchen sensors' do.
#
# v1.12 (07-12-2026, Z2M Bridge deep review): the disagreement warning says the plugin puts its
#   own value back only when that value is one the setting accepts ("when the setting takes that
#   value" read as "already has it").
#
# v1.11 (07-12-2026, Z2M Bridge deep review): the 36-hour warning joins the settings it does not
#   write with "and" and counts them (pin and it, pins and them, the other drifted setting or
#   settings), names a pinned setting with no reading whose pin this script cannot send without
#   calling it a disagreement, no longer says the plugin keeps putting back a pin it may refuse (an
#   on/off or number pin it cannot send is said to be one), and its dashes are ASCII.
#
# v1.10 (07-12-2026, Z2M Bridge deep review): the unusable-pin warning no longer says nothing
#   has been written (other settings may have been), and it names a clash with another pinned
#   setting, or says the plugin's write is not landing, as the other branches do.
#
# v1.9 (07-12-2026, Z2M Bridge deep review): the 36-hour warning says so when nothing has been
#   written because the plugin's pin for a setting cannot be sent by this script, naming the pin
#   and the wanted value, instead of blaming the sensor.
#
# v1.8 (07-12-2026, Z2M Bridge deep review): a pinned setting with no reading is written with
#   the plugin's pin only when the pin converts to the kind this script wants (ON/OFF, an int or
#   float, the exact listed text). Otherwise the key is not written and one WARNING per key per
#   day names the stored pin and the value this script wants.
#
# v1.7 (07-12-2026, Z2M Bridge deep review): (1) a pinned setting with no reading, which this
#   script still writes, is now written with the plugin's pinned value rather than the script's own,
#   so the two writers cannot pull a sensor two ways. (2) The 36-hour warning adds the plugin-versus-
#   script disagreement to every branch that fires while a drifted setting is pinned, not only
#   when everything drifted is pinned.
#
# v1.6 (07-12-2026, Z2M Bridge deep review): (1) a pinned setting whose Indigo state is absent or
#   null is still written from here, because the plugin re-sends a pin only against a value the
#   sensor has reported. (2) When the plugin's pin and the wanted value differ, the 36-hour warning
#   says the two disagree and names both, rather than blaming the plugin's write.
#
# v1.5 (07-12-2026, Z2M Bridge deep review): (1) one writer per setting: a setting the plugin
#   pins in the device's z2mset_ props is checked, warned about and escalated as before, but
#   this script no longer WRITES it (the plugin re-sends it whenever the sensor reports).
#   (2) each publish goes to the device's own mqtt_prefix, not a fixed prefix. (3) A broker that
#   cannot be reached no longer ends the run before the state is saved. (4) The lock file moved
#   from /tmp to ~/Library/Caches.
# v1.4 (04-12-2026): paho is loaded from Zigbee2MQTT Bridge's bundle first (2.1.0), the
#   bundle folder in front of sys.path only for that import, so every MQTT script uses one copy.
# v1.3 (29-09-2026): also holds the TEMPERATURE AND HUMIDITY reporting settings, on six
#   sensors (lounge x3, Bathroom Basin, Bedroom 1 x2) that now serve as room thermometers
#   for the heating. The presence settings stay on the two bedroom sensors only - each
#   sensor gets its own list (desired_for). A battery change resets both to defaults.
# v1.2 (02-09-2026, Dashboards deep review): (1) a sensor that is disabled in
#   Indigo, or has not talked for two hours, is not "awake" whatever its frozen
#   presence flag says — the watch was republishing to it every 30 minutes for
#   ever and could never escalate. (2) The 36-hour escalation is judged BEFORE
#   the awake/asleep branch, and its message says what the evidence says: "N
#   re-asserts sent, still drifted" is a topic or token problem, not a sleep
#   problem. (3) MQTT: a real connect timeout (the old value was being passed as
#   paho's KEEPALIVE), a guarded port, publish failures caught per sensor,
#   shorter waits, no empty-username login, and paho imported normally before
#   falling back to Zigbee2MQTTBridge's bundle — appended to sys.path, never
#   put in front of everything the Dashboards host imports. (4) An empty-string
#   state does not satisfy an intended False. (5) Literal defaults for the
#   state and lock paths, derived from Indigo.

import os
import sys
import json
import fcntl
import logging
import traceback
from datetime import datetime, timedelta

_PA_ROOT = "/Library/Application Support/Perceptive Automation"
if _PA_ROOT not in sys.path:      # exec()ed hourly from the Dashboards host — never grow its path
    sys.path.insert(0, _PA_ROOT)
_settings_slip = None                       # (kind of error, line) when the file cannot be read
try:
    from IndigoSecrets import MQTT_BROKER
except ImportError:
    # No default. The old fallback hardcoded this house's broker address, which
    # both leaked the real LAN into a public repo and silently pointed anyone
    # else's install at an address that is not theirs. Absent means absent —
    # publish() says so and skips.
    MQTT_BROKER = ""
except Exception as e:                      # a slip in the file: never quote it, it may hold a password
    MQTT_BROKER = ""
    _settings_slip = (type(e).__name__, getattr(e, "lineno", None))
try:
    from IndigoSecrets import MQTT_PORT
except ImportError:
    MQTT_PORT = 1883
except Exception as e:
    MQTT_PORT = 1883
    _settings_slip = (type(e).__name__, getattr(e, "lineno", None))
try:
    from IndigoSecrets import MQTT_USERNAME
except ImportError:
    MQTT_USERNAME = ""
except Exception as e:
    MQTT_USERNAME = ""
    _settings_slip = (type(e).__name__, getattr(e, "lineno", None))
try:
    from IndigoSecrets import MQTT_PASSWORD
except ImportError:
    MQTT_PASSWORD = ""
except Exception as e:
    MQTT_PASSWORD = ""
    _settings_slip = (type(e).__name__, getattr(e, "lineno", None))

# ======================================
# CONFIG
# ======================================
# The two bedroom sensors, by Indigo device id, which hold DESIRED: a 120-second
# absence delay and full radar range. A new sensor does not go here, but in
# ALL_SENSOR_IDS and PIR_SENSOR_IDS below. The z2m friendly_name (the MQTT
# topic) is read from the device's plugin props at run time rather than pinned
# here — on 01-08-2026 the Indigo names were found bound to the OPPOSITE z2m
# devices (since corrected), so a hardcoded topic would have hit the wrong one.
SENSOR_IDS = [
    1881897017,   # Bedroom 1 Wall Presence Sensor
    623198824,    # Bedroom 1 Headboard Presence Sensor
]

# The sensors used as ROOM THERMOMETERS for the heating (29-09-2026). They get the
# temperature and humidity settings in TEMP_DESIRED, on top of the presence settings
# every sensor holds (STANDARD_DESIRED and PIR_DESIRED below).
TEMP_SENSOR_IDS = [
    1496890672,   # Living Room Twigs Presence Sensor
    1909477979,   # Living Room Left Presence Sensor
    1899487413,   # Living Room Right Presence Sensor
    1070583195,   # Bathroom Basin Presence Sensor
    623198824,    # Bedroom 1 Headboard Presence Sensor
    1881897017,   # Bedroom 1 Wall Presence Sensor
    1375665397,   # Utility Room Presence Sensor (19-12-2026)
    1570416666,   # Dining Room Presence Sensor (20-12-2026)
]

# v1.15 (21-12-2026): the sensors whose motion (PIR) check is 10 seconds (PIR_DESIRED).
# Timed in the dining room: 16 to 25 seconds from leaving to empty, against 18 to 54 at 30.
PIR_SENSOR_IDS = [
    1570416666,   # Dining Room Presence Sensor
    557577796,    # Kitchen Left Presence Sensor
    1459746226,   # Kitchen Right Presence Sensor
    1375665397,   # Utility Room Presence Sensor
    1909477979,   # Living Room Left Presence Sensor
    1899487413,   # Living Room Right Presence Sensor
    1496890672,   # Living Room Twigs Presence Sensor
    1070583195,   # Bathroom Basin Presence Sensor (v1.17)
    1035480788,   # Bathroom Cupboard Presence Sensor (v1.17)
    1213424326,   # En Suite Presence Sensor (v1.17)
    1881897017,   # Bedroom 1 Wall Presence Sensor (v1.17)
    623198824,    # Bedroom 1 Headboard Presence Sensor (v1.17)
]

# The z2m model this watch understands. Used ONLY to work out the denominator:
# how many devices of this kind exist against how many are being watched.
#
# A guard that quietly covers less than its population is the failure this
# estate keeps hitting — estate-check could not see disabled plugins, five
# repos had a CI job named "tests" that ran none, and on 04-09-2026 this watch
# was found covering 2 of 9 PS-S04D sensors with the other seven all drifted.
# In each case the guard worked perfectly on what it looked at, and nothing
# anywhere stated what it was not looking at.
#
# So the count is REPORTED every run and the unwatched set is remembered. New
# ones raise a WARNING once, because a sensor added and never wired in here is
# real drift; one already left out does not, because leaving a sensor out can be a
# deliberate choice and a permanent warning is one nobody reads.
WATCHED_MODEL = "PS-S04D"
Z2M_PLUGIN_ID = "com.clives.indigoplugin.z2mbridge"

# Intended device-side configuration.
#   indigo_state : the state name z2mbridge surfaces (camelCase)
#   z2m_key      : the snake_case property name z2m accepts on .../set
#   want         : the value the Indigo state should read
#   z2m_value    : the token to publish. A `binary` expose wants its own
#                  value_on/value_off token — ai_sensitivity_adaptive uses the
#                  STRINGS "ON"/"OFF", not a Python bool.
DESIRED = [
    # Adaptive sensitivity learns a still body as background. Off, always.
    {"indigo_state": "aiSensitivityAdaptive",   "z2m_key": "ai_sensitivity_adaptive",
     "want": False,      "z2m_value": "OFF"},
    # Seconds before the sensor reports absence. Range 1-300. A sleeping adult's
    # only radar signature is chest movement, so the 10s default turns any brief
    # loss of lock straight into "room empty".
    {"indigo_state": "absenceDelayTimer",       "z2m_key": "absence_delay_timer",
     "want": 120,        "z2m_value": 120},
    {"indigo_state": "motionSensitivity",       "z2m_key": "motion_sensitivity",
     "want": "high",     "z2m_value": "high"},
    {"indigo_state": "presenceDetectionOptions", "z2m_key": "presence_detection_options",
     "want": "both",     "z2m_value": "both"},
    # All 24 range gates enabled.
    {"indigo_state": "detectionRange",          "z2m_key": "detection_range",
     "want": 16777215,   "z2m_value": 16777215},
]

# Temperature and humidity reporting fast enough to steer a radiator (29-09-2026):
# measure every minute, report every 10 minutes, and at once on a change of 0.3 degC
# or 3% humidity. The factory setting reports hourly or on a 1 degC change. Aqara warns
# faster sampling costs battery; every one read 100% when this was set.
TEMP_DESIRED = [
    {"indigo_state": "tempAndHumiditySampling",       "z2m_key": "temp_and_humidity_sampling",
     "want": "custom",   "z2m_value": "custom"},
    {"indigo_state": "tempAndHumiditySamplingPeriod", "z2m_key": "temp_and_humidity_sampling_period",
     "want": 60,         "z2m_value": 60},
    {"indigo_state": "tempReportingInterval",         "z2m_key": "temp_reporting_interval",
     "want": 600,        "z2m_value": 600},
    {"indigo_state": "tempReportingThreshold",        "z2m_key": "temp_reporting_threshold",
     "want": 0.3,        "z2m_value": 0.3},
    {"indigo_state": "tempReportingMode",             "z2m_key": "temp_reporting_mode",
     "want": "threshold and interval", "z2m_value": "threshold and interval"},
    {"indigo_state": "humidityReportingInterval",     "z2m_key": "humidity_reporting_interval",
     "want": 600,        "z2m_value": 600},
    {"indigo_state": "humidityReportingThreshold",    "z2m_key": "humidity_reporting_threshold",
     "want": 3,          "z2m_value": 3},
    {"indigo_state": "humidityReportMode",            "z2m_key": "humidity_report_mode",
     "want": "threshold and interval", "z2m_value": "threshold and interval"},
]

# v1.16 (21-12-2026): every FP300 in the house, each holding STANDARD_DESIRED. A new FP300
# goes here first; the coverage report names one that is missing.
ALL_SENSOR_IDS = [
    1881897017,   # Bedroom 1 Wall Presence Sensor
    623198824,    # Bedroom 1 Headboard Presence Sensor
    1496890672,   # Living Room Twigs Presence Sensor
    1909477979,   # Living Room Left Presence Sensor
    1899487413,   # Living Room Right Presence Sensor
    557577796,    # Kitchen Left Presence Sensor
    1459746226,   # Kitchen Right Presence Sensor
    1375665397,   # Utility Room Presence Sensor
    1570416666,   # Dining Room Presence Sensor
    1070583195,   # Bathroom Basin Presence Sensor
    1035480788,   # Bathroom Cupboard Presence Sensor
    1213424326,   # En Suite Presence Sensor
]

# v1.16: the settings every FP300 holds. Adaptive sensitivity learns a still body as
# background; off on all of them (CliveS, 21-12-2026). v1.18: high sensitivity on all.
# v1.19: radar and motion together on all. On radar only the motion check does nothing.
STANDARD_DESIRED = [
    {"indigo_state": "aiSensitivityAdaptive",   "z2m_key": "ai_sensitivity_adaptive",
     "want": False,      "z2m_value": "OFF"},
    {"indigo_state": "motionSensitivity",       "z2m_key": "motion_sensitivity",
     "want": "high",     "z2m_value": "high"},
    {"indigo_state": "presenceDetectionOptions", "z2m_key": "presence_detection_options",
     "want": "both",     "z2m_value": "both"},
]

# v1.15: the motion (PIR) check, 2-300 s, factory 30. Aqara says a shorter one costs battery.
PIR_DESIRED = [
    {"indigo_state": "pirDetectionInterval",          "z2m_key": "pir_detection_interval",
     "want": 10,         "z2m_value": 10},
]

# v1.15: settings for one sensor only, by device id. A radar's range is its first so many of
# 24 quarter-metre zones, one bit each: 65535 is 16 zones (4 m), 4194303 is 22 (5.5 m). The
# dining room's door is about 4 m from its sensor (CliveS, 21-12-2026). v1.19: the four others
# that had been shortened are held as well, at what they read on 22-12-2026. To change a range
# for good, change it here.
EXTRA_DESIRED = {
    1570416666: [   # Dining Room Presence Sensor
        {"indigo_state": "detectionRange",            "z2m_key": "detection_range",
         "want": 65535,     "z2m_value": 65535},
    ],
    557577796: [   # Kitchen Left Presence Sensor
        {"indigo_state": "detectionRange",            "z2m_key": "detection_range",
         "want": 65535,     "z2m_value": 65535},
    ],
    1459746226: [   # Kitchen Right Presence Sensor
        {"indigo_state": "detectionRange",            "z2m_key": "detection_range",
         "want": 4194303,   "z2m_value": 4194303},
    ],
    1070583195: [   # Bathroom Basin Presence Sensor
        {"indigo_state": "detectionRange",            "z2m_key": "detection_range",
         "want": 65535,     "z2m_value": 65535},
    ],
    1035480788: [   # Bathroom Cupboard Presence Sensor
        {"indigo_state": "detectionRange",            "z2m_key": "detection_range",
         "want": 65535,     "z2m_value": 65535},
    ],
}

# Do not republish to the same sensor more often than this. A sleepy device can
# take a while to apply a set, and hammering it every tick would drain the cell.
REPUBLISH_COOLDOWN_MINUTES = 30

# How long a setting may stay wrong before a second WARNING says why it has not gone
# back. A bedroom is occupied ~10h a night, so there it means the writes are not
# landing; a room used only briefly can take longer, because each run looks once.
STALE_DRIFT_HOURS = 36

# A warning that goes on being true is said again after this long (v1.19), and a setting
# found wrong within this long of a restart is said beside it.
SAY_AGAIN_HOURS   = 24
RESTART_TIE_HOURS = 72

MQTT_TOPIC_PREFIX = "zigbee2mqtt"
MQTT_CONNECT_TIMEOUT = 20
MQTT_SETTLE_SECONDS = 1.5   # the broker ack is local; this only lets loop_start flush

_SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__)) \
    if "__file__" in globals() else \
    "/Library/Application Support/Perceptive Automation/Python Scripts"
STATE_PATH = os.path.join(_SCRIPTS_DIR, "fp300_config_watch_state.json")
LOCK_PATH  = os.path.expanduser("~/Library/Caches/fp300_config_watch.lock")

ISO = "%Y-%m-%d %H:%M:%S"


# ======================================
# HELPERS
# ======================================
_LOG_LEVELS = {
    "DEBUG":    logging.DEBUG,
    "INFO":     logging.INFO,
    "WARNING":  logging.WARNING,
    "ERROR":    logging.ERROR,
    "CRITICAL": logging.CRITICAL,
}


Z2M_PACKAGES = ("Plugins", "Zigbee2MQTTBridge.indigoPlugin", "Contents", "Packages")


def _paho():
    """Load paho from Zigbee2MQTT Bridge's bundle first, so every script uses that one copy
    (2.1.0) whichever host runs it. The bundle folder goes in front of sys.path only for
    the import and is taken out again, so it never shadows anything else the host imports.
    Falls back to whatever paho the host can find on its own (04-12-2026)."""
    mod = sys.modules.get("paho.mqtt.client")
    if mod is not None and hasattr(mod, "CallbackAPIVersion"):
        return mod
    try:
        pkgs = os.path.join(indigo.server.getInstallFolderPath(), *Z2M_PACKAGES)
    except Exception:
        pkgs = ""
    if pkgs and os.path.isdir(os.path.join(pkgs, "paho")):
        for name in [m for m in sys.modules if m == "paho" or m.startswith("paho.")]:
            del sys.modules[name]
        sys.path.insert(0, pkgs)
        try:
            import paho.mqtt.client as mqtt
            return mqtt
        except Exception:
            pass
        finally:
            try:
                sys.path.remove(pkgs)
            except ValueError:
                pass
    try:
        import paho.mqtt.client as mqtt
        return mqtt
    except Exception:
        return None


def _lvl(level):
    """Map a level NAME to a Python logging int.

    indigo.server.log(level=...) wants an int. A STRING is silently ignored
    and the line logs as plain Info, which hid every WARNING and ERROR raised
    through log() until this was corrected (21-07-2026).
    """
    if isinstance(level, int):
        return level
    return _LOG_LEVELS.get(str(level).upper(), logging.INFO)


def log(message, level="INFO"):
    indigo.server.log(f"[{datetime.now().strftime('%H:%M:%S.%f')[:-3]}] {message}", level=_lvl(level))


def _scripts_dir():
    """Python Scripts sits at the Perceptive Automation ROOT, one level above
    the versioned folder getInstallFolderPath() returns."""
    return os.path.join(os.path.dirname(indigo.server.getInstallFolderPath()), "Python Scripts")


def _comm_age_hours(dev, now):
    """Hours since the sensor last talked to its plugin, or None if unknown."""
    lsc = getattr(dev, "lastSuccessfulComm", None)
    if not isinstance(lsc, datetime):
        return None
    try:
        return (now - lsc).total_seconds() / 3600.0
    except Exception:
        return None


def _cfg(name, default):
    """Read a module-level tunable defensively.

    A script's main() can execute with module-level names absent from its
    globals entirely (weekly_home_digest v1.2, 03-07-2026) even though the top
    level binds them unconditionally. Functions resolve fine, constants may not.
    """
    return globals().get(name, default)


def _fmt(dt):
    return dt.strftime(ISO) if isinstance(dt, datetime) else None


def _parse(text):
    try:
        return datetime.strptime(str(text), ISO)
    except (ValueError, TypeError):
        return None


# ======================================
# PURE LOGIC (no Indigo, no MQTT, no disk — unit-testable)
# ======================================
def matches(actual, want):
    """Compare a live state against an intended value, tolerating type drift.

    Indigo hands back bools as True/False but a saved config dialog can turn a
    numeric-looking value into a string, so never compare straight across.
    """
    if isinstance(want, bool):
        if isinstance(actual, str):
            # "" is a non-reading, not a False (v1.2) — it satisfied want=False
            return actual.strip().lower() in (("true", "on", "1") if want
                                              else ("false", "off", "0"))
        return bool(actual) == want
    if isinstance(want, int):
        try:
            return int(actual) == want
        except (TypeError, ValueError):
            return False
    if isinstance(want, float):
        try:
            return abs(float(actual) - want) < 1e-6
        except (TypeError, ValueError):
            return False
    return str(actual).strip().lower() == str(want).strip().lower()


def desired_for(dev_id, presence_ids, temp_ids, desired, temp_desired,
                pir_ids=(), pir_desired=(), extra=None, all_ids=(), standard=()):
    """The settings one sensor should hold: any of its own, the presence list for the
    bedroom sensors, the temperature list for the room thermometers, the motion check for
    the room sensors (v1.15) and the standard list for every FP300 (v1.16), each list it is
    in. A setting named by two lists is kept once, first wins, so its own comes first."""
    out = list((extra or {}).get(dev_id, []))
    if dev_id in presence_ids:
        out.extend(desired)
    if dev_id in temp_ids:
        out.extend(temp_desired)
    if dev_id in pir_ids:
        out.extend(pir_desired)
    if dev_id in all_ids:
        out.extend(standard)
    seen, unique = set(), []
    for item in out:
        if item["z2m_key"] not in seen:
            seen.add(item["z2m_key"])
            unique.append(item)
    return unique


def watched_ids(presence_ids, temp_ids, *more):
    """Every sensor the watch covers, each once, in the order first listed."""
    seen, out = set(), []
    for dev_id in list(presence_ids) + list(temp_ids) + [i for m in more for i in m]:
        if dev_id not in seen:
            seen.add(dev_id)
            out.append(dev_id)
    return out


_MISSING = object()


def find_drift(states, desired):
    """Return the list of desired entries whose live state is wrong.

    An ABSENT state — or one present but None — counts as drift in its own
    right. Neither can be folded into the value comparison: both read back as
    None, and None against an intended False compares EQUAL, so a sensor that
    had never reported would have looked perfectly healthy. None is not a
    legitimate reading for any of these settings.
    """
    out = []
    for item in desired:
        actual = states.get(item["indigo_state"], _MISSING)
        if actual is _MISSING or actual is None:
            out.append(dict(item, actual="<state absent>" if actual is _MISSING else None,
                            unreported=True))
        elif not matches(actual, item["want"]):
            out.append(dict(item, actual=actual))
    return out


def build_payload(drift):
    """The z2m /set body that corrects everything currently wrong."""
    return {item["z2m_key"]: item["z2m_value"] for item in drift}


def describe(drift):
    return ", ".join(f"{d['indigo_state']}={d['actual']!r} (want {d['want']!r})"
                     for d in drift)


def should_publish(now, last_publish, cooldown_minutes):
    """True when the cooldown since the last publish to this sensor has expired."""
    if last_publish is None:
        return True
    return (now - last_publish) >= timedelta(minutes=cooldown_minutes)


def is_news(record, what, now):
    """True when `what` has not been said of this sensor in the last day, and notes it as said
    (v1.19: one wrong setting left the same warning at every run).

    `what` names the settings that are wrong, never the sentence, whose dates and counts move.
    Everything said is kept until the sensor is right again, so two sets of wrong settings that
    take turns are not said at each run. It is in the state file, so a restart is not a reason to
    say it all again."""
    said = record.get("said")
    if not isinstance(said, dict):
        said = record["said"] = {}
    last = _parse(said.get(what))
    if last is not None and timedelta(0) <= now - last < timedelta(hours=_cfg("SAY_AGAIN_HOURS", 24)):
        return False
    said[what] = _fmt(now)
    return True


# ======================================
# INDIGO / MQTT
# ======================================
def bridge_running():
    """False only when Zigbee2MQTT Bridge is installed and not running: its sensors then keep
    the last readings it left, and all of them would pass as right (v1.19). A plugin Indigo does
    not know reads as not running too, and a question that fails says nothing, so both let the
    run go on."""
    try:
        plugin = indigo.server.getPlugin(_cfg("Z2M_PLUGIN_ID", ""))
        return plugin.isRunning() or not plugin.isInstalled()
    except Exception:
        return True


def _plugin_props(dev):
    """The z2m plugin's props for a device.

    Read from globalProps first: a foreign plugin's pluginProps can come back
    EMPTY from another host's context (197 of 221 devices, measured 21-07-2026),
    and an empty read is indistinguishable from "not set".
    """
    props = {}
    try:
        props = dev.globalProps.get(dev.pluginId) or {}
    except Exception:
        props = {}
    if not props:
        props = dev.pluginProps or {}
    if not props:
        try:
            props = dev.ownerProps or {}
        except Exception:
            props = {}
    return props


def friendly_name(dev):
    """The z2m friendly_name, i.e. the MQTT topic for this device."""
    props = _plugin_props(dev)
    return props.get("friendly_name") or props.get("friendlyName") or ""


def mqtt_prefix(dev):
    """The base topic of the zigbee2mqtt instance this device belongs to (v1.5). The plugin
    keys devices by (mqtt_prefix, friendly_name); a blank prefix falls back to the house one."""
    value = str(_plugin_props(dev).get("mqtt_prefix") or "").strip().strip("/")
    return value or str(_cfg("MQTT_TOPIC_PREFIX", "zigbee2mqtt"))


def pinned_values(dev):
    """{z2m key: stored text} for the settings the plugin pins on this device in its
    z2mset_<key> props (v1.5).

    Zigbee2MQTT Bridge re-sends a pinned value whenever the sensor reports, so this script
    leaves those to the plugin and does not write them. A blank value means 'not managed'
    there, so it is not a pin."""
    out = {}
    for key, value in _plugin_props(dev).items():
        if not str(key).startswith("z2mset_"):
            continue
        if value is None or str(value).strip() == "":
            continue
        out[str(key)[len("z2mset_"):]] = str(value).strip()
    return out


def split_pinned(drift, pinned):
    """(to_write, left_to_plugin): drifted settings this script writes, and those it leaves.

    The plugin re-asserts a pin only against a value the sensor has reported, never against an
    absent or null state, so a pinned setting with no reading still has this script as its only
    writer (v1.6)."""
    left = [d for d in drift if d["z2m_key"] in pinned and not d.get("unreported")]
    write = [d for d in drift if d not in left]
    return write, left


def pin_value(raw, item):
    """A pin's stored text as the value to publish, or None when the plugin itself would
    refuse that pin (v1.8). The value must convert to the kind of the value wanted here: an
    on/off setting takes a true/false word as this script's "ON"/"OFF" token, a number takes
    an int (kept as an int) or a finite float, and a text setting takes only the exact text
    this script lists for it."""
    text = str(raw).strip()
    want = item.get("want")
    if isinstance(want, bool):
        if text.lower() in ("true", "1", "yes", "on"):
            return "ON"
        if text.lower() in ("false", "0", "no", "off"):
            return "OFF"
        return None
    if isinstance(want, (int, float)):
        try:
            return int(text)
        except ValueError:
            pass
        try:
            number = float(text)
        except ValueError:
            return None
        return number if number == number and number not in (float("inf"), float("-inf")) else None
    return text if text == str(item.get("z2m_value")) else None


def pin_unsendable(raw, item):
    """True when the plugin's pin is not a value of this setting's kind, so the plugin's own check
    refuses it and never sends it (v1.11): an on/off setting pinned to anything but a true/false
    word, or a number setting pinned to anything but a finite number. A text pin is never judged
    here, because this script does not hold the list of texts a setting takes."""
    if isinstance(item.get("want"), (bool, int, float)):
        return pin_value(raw, item) is None
    return False


def and_join(words):
    """'a', 'a and b', 'a, b and c' (v1.11)."""
    words = list(words)
    if len(words) < 2:
        return "".join(words)
    return f"{', '.join(words[:-1])} and {words[-1]}"


def with_pin_values(to_write, pins):
    """(usable, unusable): to_write with a pinned setting's value taken from the pin, not from
    this script, so a write from here never contradicts the plugin's own (v1.7), and the pinned
    settings whose pin is not a value the plugin would accept, which are not written (v1.8)."""
    usable, unusable = [], []
    for d in to_write:
        if d["z2m_key"] not in pins:
            usable.append(d)
            continue
        value = pin_value(pins[d["z2m_key"]], d)
        if value is None:
            unusable.append(d)
        else:
            usable.append(dict(d, z2m_value=value))
    return usable, unusable


def warn_unusable_pins(unusable, pins, record, dev_name, now):
    """One WARNING per key per day for a pin that cannot be used (v1.8), kept in the record."""
    today = now.strftime("%Y-%m-%d")
    warned = record.get("pin_warned")
    if not isinstance(warned, dict):
        warned = {}
    for item in unusable:
        key = item["z2m_key"]
        if warned.get(key) == today:
            continue
        warned[key] = today
        log(f"FP300 Config Watch: {dev_name}: the plugin pins {key} to {pins[key]!r}, which this "
            f"script cannot send (it wants {item['z2m_value']!r}), so it leaves {key} unwritten. "
            f"Make the plugin's setting for this device and this script agree", level="WARNING")
    record["pin_warned"] = warned


def _pin_agrees(raw, item):
    """True when the plugin's stored pin text means the value this script wants."""
    text = str(raw).strip().lower()
    want = item["want"]
    if isinstance(want, bool):
        if text in ("true", "1", "yes", "on"):
            return want is True
        if text in ("false", "0", "no", "off"):
            return want is False
        return False
    try:
        return float(text) == float(item["z2m_value"])
    except (TypeError, ValueError):
        return text == str(item["z2m_value"]).strip().lower()


def pin_disagreements(left_to_plugin, pins):
    """Describe each pinned drifted setting whose pin is not the value this script wants. A pin
    the plugin cannot send (pin_unsendable) is said to be one (v1.11)."""
    out = []
    for item in left_to_plugin:
        raw = pins.get(item["z2m_key"])
        if raw is not None and not _pin_agrees(raw, item):
            sent = ", which it cannot send, and" if pin_unsendable(raw, item) else ","
            out.append(f"{item['z2m_key']} (plugin pins {raw!r}{sent} this script wants "
                       f"{item['z2m_value']!r})")
    return out


def disagreement_words(clash):
    """'disagree about the setting: ...' and what to do, for the start 'The plugin and this
    script'. The plugin puts its pin back only when its pin is a value the setting accepts, and
    never a pin it cannot send, so this does not say it keeps putting its own value back (v1.11).
    v1.12: "when the setting takes that value" read as "already has that value" (AUDIT-S1c N2)."""
    noun = "the setting" if len(clash) == 1 else "the settings"
    return (f"disagree about {noun}: {'; '.join(clash)}. The plugin puts its own value back only "
            f"when its value is one the setting accepts, so change one of the two to match.")


def unusable_words(unusable, pins):
    """'this script does not write a and b, because ...', or "" when there are none (v1.11).

    Neither writer sends such a setting: the plugin re-sends a pin only against a reading, these
    have none, and this script cannot send the pin. So it is not called a disagreement."""
    if not unusable:
        return ""
    keys = and_join(u["z2m_key"] for u in unusable)
    pinned = "it to a value" if len(unusable) == 1 else "them to values"
    cannot = "; ".join(f"{u['z2m_key']} (the plugin pins {pins[u['z2m_key']]!r}, "
                       f"this script wants {u['z2m_value']!r})" for u in unusable)
    return (f"this script does not write {keys}, because the plugin pins {pinned} this script "
            f"cannot send: {cannot}. Make the plugin's setting for this device and this script "
            f"agree.")


def publish(sets):
    """Publish {(mqtt_prefix, friendly_name): payload} to z2m. Returns {key: why it did not
    go}, with "" for a write the broker took (v1.19).

    Acceptance by the BROKER is all we can see here. Whether the sensor applied
    it is confirmed by the next run seeing the state flip, never by this return.
    """
    if not sets:
        return {}
    import time
    mqtt = _paho()
    if mqtt is None:
        log("FP300 Config Watch: paho-mqtt is not installed (and Zigbee2MQTTBridge's "
            "bundle does not carry it) - cannot re-assert over MQTT", level="ERROR")
        return dict.fromkeys(sets, "paho-mqtt was not installed")

    try:
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    except Exception:
        client = mqtt.Client()
    user = str(_cfg("MQTT_USERNAME", "") or "")
    if user:                                     # an explicit empty username is not "no username"
        client.username_pw_set(user, _cfg("MQTT_PASSWORD", ""))
    broker = str(_cfg("MQTT_BROKER", "") or "").strip()
    if not broker:
        if _cfg("_settings_slip", None):        # main() has already said why
            return dict.fromkeys(sets, "IndigoSecrets.py could not be read")
        log("MQTT_BROKER is not set - add it to IndigoSecrets.py "
            "(e.g. MQTT_BROKER = \"192.168.1.10\"). Skipping the re-assert.",
            level="ERROR")
        return dict.fromkeys(sets, "MQTT_BROKER was not set")
    try:
        port = int(_cfg("MQTT_PORT", 1883) or 1883)
    except (TypeError, ValueError):
        port = 1883
    try:
        # The socket connect timeout is a property; the third positional
        # argument of connect() is the KEEPALIVE, which is where the old
        # value went — so the real connect wait was paho's 5 s default.
        client.connect_timeout = float(_cfg("MQTT_CONNECT_TIMEOUT", 20))
    except Exception:
        pass
    try:
        client.connect(broker, port, keepalive=60)
    except Exception as exc:
        # An unreachable broker must not end the run before main() saves its state (v1.5).
        log(f"FP300 Config Watch: could not reach the MQTT broker ({exc}), "
            f"skipping the re-assert this run", level="WARNING")
        return dict.fromkeys(sets, "the MQTT broker could not be reached")
    client.loop_start()
    results = dict.fromkeys(sets, "the MQTT broker did not take it")
    try:
        for key, payload in sets.items():
            prefix, name = key
            topic = f"{prefix}/{name}/set"
            try:
                result = client.publish(topic, json.dumps(payload), qos=1)
                result.wait_for_publish(3)          # the broker is local; 3 s is plenty
                accepted = result.is_published()
            except (RuntimeError, ValueError) as exc:  # paho raises on a dropped socket / full queue
                accepted = False
                log(f"FP300 Config Watch: publish to {name} failed: {exc}", level="WARNING")
            if accepted:
                results[key] = ""
                # In a quiet run too. "Sent", because only a later reading shows it was taken.
                log(f"FP300 Config Watch: sent {json.dumps(payload)} to {topic}")
            else:
                log(f"FP300 Config Watch: broker did not accept the write for "
                    f"{name}", level="WARNING")
        time.sleep(float(_cfg("MQTT_SETTLE_SECONDS", 1.5)))
    finally:
        client.loop_stop()
        try:
            client.disconnect()
        except Exception:
            pass
    return results


# ======================================
# STATE
# ======================================
def discover_population():
    """Every Indigo device of WATCHED_MODEL, as {id: name}.

    Reads the model from the z2m plugin's props. Foreign plugin props read
    EMPTY through `pluginProps` from another host, so this uses globalProps —
    the estate rule. A device whose props cannot be read is left out rather
    than guessed at, so the denominator can only ever under-state, never
    invent a sensor that is not there.
    """
    model = _cfg("WATCHED_MODEL", "")
    out = {}
    if not model:
        return out
    try:
        devices = indigo.devices
    except Exception:
        return out
    for dev in devices:
        try:
            props = dev.globalProps.get(dev.pluginId, {}) or {}
            if str(props.get("model") or "") == model:
                out[dev.id] = dev.name
        except Exception:
            continue
    return out


def coverage_report(state, watched_ids, quiet=False):
    """Say what this watch covers, and warn when something new is not covered.

    Returns the unwatched {id: name}. The INFO line runs every time so the
    denominator is never invisible; the WARNING fires only for ids that were
    not in the population last run, so a deliberate omission stays quiet while
    a newly added sensor does not.
    """
    population = discover_population()
    if not population:
        return {}
    unwatched = {i: n for i, n in population.items() if i not in set(watched_ids)}
    if not quiet:
        log(f"FP300 Config Watch: watching {len(watched_ids)} of {len(population)} "
            f"{_cfg('WATCHED_MODEL','')} sensors")
    known = {int(i) for i in state.get("known_population", [])}
    fresh = {i: n for i, n in unwatched.items() if i not in known}
    if fresh and known:
        # `known` empty means this is the first run since the check shipped —
        # report the standing set as INFO, not as seven new faults.
        log(f"FP300 Config Watch: {len(fresh)} sensor(s) of this model are NOT "
            f"watched and were not here last run - "
            f"{', '.join(sorted(fresh.values()))}. Add the id(s) to ALL_SENSOR_IDS "
            f"and PIR_SENSOR_IDS (TEMP_SENSOR_IDS too for a room thermometer), or "
            f"leave them out deliberately and this will not ask again.",
            level="WARNING")
    elif unwatched and not quiet:
        log(f"FP300 Config Watch: {len(unwatched)} not watched (unchanged) - "
            f"{', '.join(sorted(unwatched.values()))}")
    state["known_population"] = sorted(population)
    return unwatched


def load_state(path):
    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict) and isinstance(data.get("sensors"), dict):
            return data
    except FileNotFoundError:
        pass
    except Exception as exc:
        log(f"FP300 Config Watch: state file unreadable ({exc}) - starting fresh",
            level="WARNING")
    return {"version": 1, "sensors": {}}


def save_state(path, state):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(state, fh, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


# ======================================
# MAIN
# ======================================
def main(dry_run=False, quiet=False):
    now = datetime.now()
    slip = _cfg("_settings_slip", None)
    if slip:
        log(f"FP300 Config Watch: IndigoSecrets.py could not be read ({slip[0]}"
            f"{f' at line {slip[1]}' if slip[1] else ''}), so this script can put no "
            f"setting back until it is mended", level="ERROR")
    desired  = _cfg("DESIRED", [])
    cooldown = _cfg("REPUBLISH_COOLDOWN_MINUTES", 30)
    stale_h  = _cfg("STALE_DRIFT_HOURS", 36)
    path     = _cfg("STATE_PATH", os.path.join(_scripts_dir(), "fp300_config_watch_state.json"))
    state    = load_state(path)
    sensors  = state.get("sensors", {})

    if not bridge_running():
        if not state.get("bridge_stopped") or not quiet:
            log("FP300 Config Watch: Zigbee2MQTT Bridge is not running, so its readings are "
                "old and the sensors' settings cannot be checked until it is", level="WARNING")
        state["bridge_stopped"] = state.get("bridge_stopped") or _fmt(now)
        if not dry_run:
            save_state(path, state)
        return
    if state.pop("bridge_stopped", None):
        log("FP300 Config Watch: Zigbee2MQTT Bridge is running again, so the sensors' "
            "settings are being checked again")

    pending, drifted, healthy = {}, [], []
    news = not quiet                        # a run by hand says everything, every time

    presence_ids = list(_cfg("SENSOR_IDS", []))
    temp_ids     = list(_cfg("TEMP_SENSOR_IDS", []))
    temp_desired = _cfg("TEMP_DESIRED", [])
    pir_ids      = list(_cfg("PIR_SENSOR_IDS", []))
    pir_desired  = _cfg("PIR_DESIRED", [])
    extra        = _cfg("EXTRA_DESIRED", {})
    all_ids      = list(_cfg("ALL_SENSOR_IDS", []))
    standard     = _cfg("STANDARD_DESIRED", [])
    watched = watched_ids(presence_ids, temp_ids, pir_ids, list(extra), all_ids)
    try:
        coverage_report(state, watched, quiet=quiet)
    except Exception as exc:
        # Coverage is diagnostics. It must never stop the watch doing its job.
        log(f"FP300 Config Watch: coverage check failed ({exc}) - continuing",
            level="WARNING")

    for dev_id in watched:
        key    = str(dev_id)
        record = sensors.get(key)
        record = record if isinstance(record, dict) else {}
        try:
            dev = indigo.devices[dev_id]
        except Exception:
            if is_news(record, "not found", now) or not quiet:
                log(f"FP300 Config Watch: device {dev_id} not found - has it been "
                    f"deleted or renumbered?", level="WARNING")
            sensors[key] = record
            continue
        if not getattr(dev, "enabled", True):
            # Disabled in Indigo: its states are frozen and z2m may not even be
            # tracking it. Skip without touching its record (v1.2).
            if not quiet:
                log(f"FP300 Config Watch: {dev.name} is disabled in Indigo - skipping")
            continue

        states = dict(dev.states)
        drift  = find_drift(states, desired_for(dev_id, presence_ids, temp_ids,
                                                desired, temp_desired,
                                                pir_ids, pir_desired, extra,
                                                all_ids, standard))

        # A rise in powerOutageCount means the sensor has restarted, which is what silently
        # undid the 24-Jun-2026 settings. Mostly it keeps them (seven times of seven since
        # October 2026), so it is said plainly and remembered for the drift line (v1.19).
        try:
            count = int(states.get("powerOutageCount"))
        except (TypeError, ValueError, OverflowError):    # none, or not a number: keep the last
            count = None                                  # count, or the next rise is missed
        if count is not None:
            try:
                was = int(record.get("power_outage_count"))
            except (TypeError, ValueError):                       # the first look
                was = count
            if count > was:
                record["restarted"] = _fmt(now)
                log(f"FP300 Config Watch: {dev.name} has restarted (power outage count {was} "
                    f"to {count}){'' if drift else ', and its settings are unchanged so far'}")
            record["power_outage_count"] = count

        if not drift:
            healthy.append(dev.name)
            if record.get("drift_since"):
                log(f"FP300 Config Watch: {dev.name} now holds all its settings (wrong since "
                    f"{record['drift_since']})")
            for old in ("drift_since", "publish_count", "wrong", "said", "not_sent"):
                record.pop(old, None)
            sensors[key] = record
            continue

        pins = pinned_values(dev)
        to_write, left_to_plugin = split_pinned(drift, set(pins))
        to_write, unusable = with_pin_values(to_write, pins)
        warn_unusable_pins(unusable, pins, record, dev.name, now)
        # The date and the count of writes belong to the settings that are wrong, so one that
        # was right at the last look starts both again (v1.19). One that keeps coming and going
        # puts off the 36-hour line that way; the daily line still names every wrong setting.
        wrong = sorted(d["z2m_key"] for d in drift)
        if not set(wrong) <= set(record.get("wrong") or wrong):
            record.pop("drift_since", None)
            record.pop("publish_count", None)
        record["wrong"] = wrong
        record["drift_since"] = record.get("drift_since") or _fmt(now)

        # Escalation is judged ONCE, before the awake/asleep branch (v1.2): a
        # sensor that was awake every time, took the write every time and is
        # STILL drifted is the case that most needs a human, and it never
        # reached the old warning because that lived on the asleep path only.
        drift_since = _parse(record.get("drift_since"))
        try:
            publishes = int(record.get("publish_count", 0) or 0)
        except (TypeError, ValueError):
            publishes = 0
        restarted = _parse(record.get("restarted"))
        tied = (restarted is not None and drift_since is not None and timedelta(0)
                <= drift_since - restarted <= timedelta(hours=_cfg("RESTART_TIE_HOURS", 72)))
        drifted.append(f"{dev.name}: {describe(drift)}"
                       + (f" (seen to have restarted at {record['restarted']})" if tied else ""))
        what = ", ".join(wrong)
        news = is_news(record, f"wrong: {what}", now) or news
        overdue = drift_since is not None and (now - drift_since) > timedelta(hours=stale_h)
        if overdue and (is_news(record, f"still wrong: {what}", now) or not quiet):
            # v1.11: an unusable pin (pinned, no reading, a value this script cannot send) is
            # sent by neither writer, so it has its own words, not the disagreement's.
            clash = pin_disagreements(left_to_plugin, pins)
            cannot = unusable_words(unusable, pins)
            note = ((f" {cannot[:1].upper()}{cannot[1:]}" if cannot else "")
                    + (f" The plugin and this script also {disagreement_words(clash)}"
                       if clash else ""))
            if unusable and not to_write:
                # Other drifted settings the plugin pins keep the sensor drifted too: say so,
                # without naming the unusable pin twice.
                if clash:
                    others = f" The plugin and this script also {disagreement_words(clash)}"
                elif left_to_plugin:
                    one = len(left_to_plugin) == 1
                    others = (f" The other drifted {'setting is' if one else 'settings are'} "
                              f"pinned in the plugin, which writes {'it' if one else 'them'}: its "
                              f"write is not landing, check its z2mset_ props and the z2m log.")
                else:
                    others = ""
                log(f"FP300 Config Watch: {dev.name} has been drifted since "
                    f"{record['drift_since']} and {cannot}{others}", level="WARNING")
            elif publishes and to_write:
                log(f"FP300 Config Watch: {dev.name} is still drifted after {publishes} "
                    f"re-assert(s) since {record['drift_since']} - the broker accepts the "
                    f"writes but the sensor is not applying them: check its z2m "
                    f"friendly_name and the z2m log.{note}", level="WARNING")
            elif left_to_plugin and not to_write and clash:
                log(f"FP300 Config Watch: {dev.name} has been drifted since "
                    f"{record['drift_since']} and the plugin and this script "
                    f"{disagreement_words(clash)}", level="WARNING")
            elif left_to_plugin and not to_write:
                log(f"FP300 Config Watch: {dev.name} has been drifted since "
                    f"{record['drift_since']} and every drifted setting is pinned in the "
                    f"plugin, which writes it: the plugin's write is not landing, check its "
                    f"z2mset_ props and the z2m log", level="WARNING")
            else:
                # This run's own attempt comes later, so the reason is the last run's (v1.19).
                why = record.get("not_sent")
                log(f"FP300 Config Watch: {dev.name} has been drifted since "
                    f"{record['drift_since']} and nothing has been sent to it since"
                    f"{f': at the last check {why}' if why else ''}.{note}", level="WARNING")

        # An FP300 is a sleepy battery device. z2m does not reliably queue a
        # write for one, and an asleep sensor silently no-ops the set — so only
        # write while it reports presence, i.e. somebody is in the room. And a
        # presence flag on a sensor that has not talked for two hours is a
        # FROZEN flag, not a person (v1.2).
        awake = bool(states.get("presence")) or bool(states.get("onOffState"))
        comm_age = _comm_age_hours(dev, now)
        stale = comm_age is not None and comm_age > 2.0
        name  = friendly_name(dev)
        if not to_write:
            if not quiet and left_to_plugin:
                log(f"FP300 Config Watch: {dev.name}: every drifted setting is pinned in the "
                    f"plugin, which writes it, so not writing from here")
        elif not name:
            record["not_sent"] = "it had no z2m friendly_name"
            if is_news(record, "no name", now) or not quiet:
                log(f"FP300 Config Watch: {dev.name} has no z2m friendly_name in its "
                    f"plugin props - cannot address it over MQTT", level="WARNING")
        elif stale:
            record["not_sent"] = "it had not been heard from for over two hours"
            if not quiet:
                log(f"FP300 Config Watch: {dev.name} last talked {comm_age:.1f} h ago - "
                    f"treating it as asleep whatever its presence flag says")
        elif not awake:
            record["not_sent"] = "nobody was in the room"
            if not quiet:
                log(f"FP300 Config Watch: {dev.name} is asleep - will re-assert at the "
                    f"first hourly check that finds somebody in the room")
        elif not should_publish(now, _parse(record.get("last_publish")), cooldown):
            if not quiet:
                log(f"FP300 Config Watch: {dev.name} written to recently - "
                    f"waiting for it to apply")
        else:
            pkey = (mqtt_prefix(dev), name)
            pending[pkey] = build_payload(to_write)
            record["_publish_key"] = pkey

        sensors[key] = record

    if drifted and news:
        log(f"FP300 Config Watch: configuration drift on {len(drifted)} sensor(s) "
            f"- {' | '.join(drifted)}", level="WARNING")

    if pending and not dry_run:
        results = publish(pending)
        for record in sensors.values():
            pkey = record.pop("_publish_key", None)
            if pkey not in results:
                continue
            if results[pkey]:
                record["not_sent"] = results[pkey]
                continue
            record.pop("not_sent", None)
            record["last_publish"] = _fmt(now)
            try:
                record["publish_count"] = int(record.get("publish_count", 0) or 0) + 1
            except (TypeError, ValueError):
                record["publish_count"] = 1
    else:
        for record in sensors.values():
            record.pop("_publish_key", None)
        if pending and dry_run:
            log(f"FP300 Config Watch DRY RUN - would publish: "
                f"{json.dumps({f'{k[0]}/{k[1]}': v for k, v in pending.items()})}")

    state["version"]  = 1
    state["sensors"]  = sensors
    state["last_run"] = _fmt(now)
    if not dry_run:
        save_state(path, state)

    if not drifted and not quiet:
        log(f"FP300 Config Watch: all {len(healthy)} sensor(s) hold the intended "
            f"configuration")


def _run():
    """Take an exclusive lock so two runs can never interleave a state write."""
    try:
        lock_path = _cfg("LOCK_PATH", os.path.expanduser("~/Library/Caches/fp300_config_watch.lock"))
        os.makedirs(os.path.dirname(lock_path), exist_ok=True)
        handle = open(lock_path, "w", encoding="utf-8")
    except Exception:
        handle = None
    if handle is not None:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except (OSError, IOError):
            log("FP300 Config Watch: another run is in progress - skipping")
            handle.close()
            return
    try:
        main(quiet=bool(globals().get("FP300_CONFIG_WATCH_QUIET")))
    finally:
        if handle is not None:
            try:
                fcntl.flock(handle, fcntl.LOCK_UN)
            finally:
                handle.close()


# Guard allows a test harness to exec this file and call main() directly.
# Uses builtins because Indigo runs each script with its own injected
# namespace, so globals() is not shared across exec() boundaries.
import builtins as _builtins
if not getattr(_builtins, "_fp300_config_watch_core_only", False):
    try:
        _run()
    except Exception:
        # Script Ticker and Dashboards hand a script TICK_MEMORY. They say a failure once, and
        # Script Ticker raises one plain ERROR if it goes on, but only if it reaches them (v1.19).
        if "TICK_MEMORY" in globals():
            raise
        log("FP300 Config Watch FAILED:\n" + traceback.format_exc(), level="ERROR")
