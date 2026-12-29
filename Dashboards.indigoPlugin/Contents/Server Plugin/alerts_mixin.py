#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    alerts_mixin.py
# Description: The Alerts page's rules, kept and judged by the plugin (3.47.0).
#              Until 3.46.0 the rules lived in each browser's localStorage and
#              were judged by page JavaScript, so a rule only fired while a
#              dashboard tab was open, and only as a browser notification,
#              which needs an https address. They now live in the settings
#              store (alertRules, alertsActive, alertEmail) and are judged here
#              on Indigo's own change callbacks, with no page open, and each
#              firing is delivered by Pushover (through the Pushover plugin,
#              as Log_Error_Watch.py sends), by email (Indigo's own mail
#              settings), and/or offered to open pages ("browser").
#
#              The judgement is a straight port of dashboards-alerts.js
#              (judgeDevice, judgeVariable, ruleKey, the 30 s per-rule
#              cooldown, every rule on a device judged against the SAME
#              earlier reading). tests/lib/alert_rule_cases.json holds both
#              to the same answers, case for case.
#
#              Nothing here blocks the Indigo callback thread: a firing is
#              decided and recorded there (all in memory), and the sending is
#              handed to one worker thread. A channel that fails is logged as
#              a WARNING at most once per ALERT_WARN_GAP_S per reason and never
#              stops the other channels.
#              Plugin inherits this.
#
#              1.1 (3.70.1): a "turns on" / "turns off" rule whose name is not
#              its device's own name fires as that name alone. "Someone is at
#              the front door turned on" was reaching the phone. Whether a
#              name is the rule's own is settled when the rule is saved and
#              kept on it as `own` (settle_own), so renaming the device later
#              changes nothing; a rule saved before this is compared with the
#              device's name when it fires.
#
#              2.0 (3.78.0, competitor review wave 3): a rule can watch a
#              number ("above" / "below" a limit, on a named device state or
#              a variable), wait until a condition has held for some minutes
#              ("for"), keep to hours ("only between" / "not between"), and
#              carry its own Pushover priority and sound. These "level" rules
#              are judged by the plugin alone (the page's JavaScript port
#              covers the old on / off / change rules, which keep their exact
#              old path). An unknown reading (a device in error, a state that
#              is missing or not a number) never satisfies a comparison. Each
#              level rule remembers whether its condition is true now, since
#              when, and whether it has been told, in alert_state.json, so a
#              restart neither repeats an alert nor loses a wait. A firing
#              outside a rule's hours is kept in the recent list as "kept
#              back", and a condition still true when the hours begin is sent
#              then.
#
#              2.1 (3.96.0): an alert on a camera's device (its address one of
#              the dashboards' cameras, recordings set up) carries a link to
#              the Recordings page at that camera and moment: Pushover as its
#              supplementary URL ("Watch the recording"), email as a line.
#              The link opens at alertLinkBase, the address the phone uses
#              (set on the Alerts page), else the configured Indigo address,
#              else this Mac's LAN address.
# Author:      CliveS & Claude; Claude Fable 5.2 (1.1); Claude Opus 5.5 (2.0, 2.1); Codex GPT-6 (2.2); Claude Opus 5.6 (2.3)
# Date:        29-12-2026
# Version:     2.4

try:
    import indigo
except ImportError:
    pass

import collections
import json
import math
import os
import queue
import re
import tempfile
import threading
import time
from datetime import datetime
from decimal import Decimal

from dash_common import CAMERA_HOST_RE, log

# ============================================================
# Constants
# ============================================================

ALERT_KINDS      = ("device", "variable")
ALERT_CONDS      = {"device": ("on", "off", "change", "above", "below"),
                    "variable": ("change", "above", "below")}
ALERT_LEVEL_CONDS = ("on", "off", "above", "below")   # a condition that is true or false NOW
ALERT_LIMIT_CONDS = ("above", "below")                 # compare a number with a limit
ALERT_LIMIT_MAX  = 1e9                                 # no sensor reads past this
ALERT_HOLD_MAX_MIN = 1440                              # "for" at most a day
ALERT_HOURS_MODES = ("only", "not")                    # only between / not between
ALERT_PRIORITIES = (-1, 0, 1)                          # Pushover: quiet, normal, high
ALERT_SOUND_DEFAULT = "vibrate"                        # CliveS's choice for every push
# Pushover's own sound names (pushover.net/api#sounds, read 10-12-2026).
ALERT_SOUNDS     = ("vibrate", "none", "pushover", "bike", "bugle", "cashregister", "classical",
                    "cosmic", "falling", "gamelan", "incoming", "intermission", "magic",
                    "mechanical", "pianobar", "siren", "spacealarm", "tugboat", "alien", "climb",
                    "persistent", "echo", "updown")
ALERT_TICK_S     = 5.0              # how often waits and kept-back alerts are looked at
ALERT_STATE_RE   = re.compile(r"^[A-Za-z_][A-Za-z0-9_.]{0,63}$")
ALERT_HHMM_RE    = re.compile(r"^([01][0-9]|2[0-3]):[0-5][0-9]$")
ALERT_HELD_REASON = "kept back: outside the hours set on the rule"
# 16-12-2026: a "changes" rule outside its hours is never sent later, so its row
# must not say "kept back" (review 16-12-2026, finding 16).
ALERT_SKIPPED_REASON = "not sent: outside the hours set on the rule"
ALERT_CHANNELS   = ("pushover", "email", "browser")
ALERT_RULES_MAX  = 100
ALERT_NAME_MAX   = 80
ALERT_EMAIL_MAX  = 254
ALERT_COOLDOWN_S = 30.0             # per rule, so a chattering sensor cannot send twenty
CAMERA_PUSH_GAP_S = 120.0           # one push per view: about one per visit
CAMERA_FAILED_GAP_S = 20.0          # a rule whose push failed tries again after this
ALERT_FIRINGS_MAX = 50              # the recent-firings list the pages read
ALERT_WARN_GAP_S = 1800.0           # one WARNING per channel and reason per half hour
ALERT_BROWSER_WINDOW_S = 600        # a page raises a firing no older than this
ALERT_TEST_TTL_S = 300              # how long a test's answer is kept for the page to collect
PUSHOVER_PLUGIN_ID = "io.thechad.indigoplugin.pushover"

# 2.1: the address a recording link opens at - a scheme, a host and perhaps a
# port, nothing else (no path, query, login or spaces).
LINK_BASE_RE = re.compile(r"https?://[A-Za-z0-9.\-]+(:\d{1,5})?|https?://\[[0-9A-Fa-f:.]+\](:\d{1,5})?")
RECORDINGS_PAGE = "/public/dashboards/recordings.html"
ALERT_LINK_TITLE = "Watch the recording"
ALERT_TEST_TEXT  = "Test from Dashboards"

# Plausible, not RFC 5322: one @, no spaces, commas, semicolons, angle brackets
# or quotes (each of which would let one field carry a second recipient or a
# header), and a dotted domain.
_EMAIL_RE = re.compile(
    r"^[^@\s,;<>\"'()\[\]\\]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$")
_NONCE_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")

# JavaScript's `undefined`, for the port below: String(undefined) is
# "undefined", String(null) is "null", and a rule read from a page could have
# either.
_UNDEFINED = object()


# ============================================================
# The rule semantics — a port of dashboards-alerts.js, pure
# ============================================================

def js_str(value):
    """String(value) as JavaScript writes it, for the values a device or a
    variable can carry. Used so the texts and comparisons match the page's
    word for word: String(true) is "true", String(12.0) is "12"."""
    if value is _UNDEFINED:
        return "undefined"
    if value is None:
        return "null"
    if value is True:
        return "true"
    if value is False:
        return "false"
    if isinstance(value, float):
        if math.isnan(value):
            return "NaN"
        if math.isinf(value):
            return "Infinity" if value > 0 else "-Infinity"
        if value.is_integer() and abs(value) < 1e21:
            return str(int(value))
        r = repr(value)
        if "e" not in r:
            return r
        # Python writes an exponent below 1e-4 and from 1e16; JavaScript
        # below 1e-6 and from 1e21, as "1e-7" / "1e+21" (3.78.0: a rule's
        # limit is part of its key, which both languages build).
        mant, ex = r.split("e")
        ex = int(ex)
        if -7 < ex < 21:
            return format(Decimal(r), "f")
        return f"{mant}e{'+' if ex > 0 else '-'}{abs(ex)}"
    return str(value)


def _js_truthy(value):
    """!!value in JavaScript."""
    if value is None or value is _UNDEFINED or value is False:
        return False
    if isinstance(value, (int, float)):
        return not (value == 0 or (isinstance(value, float) and math.isnan(value)))
    if isinstance(value, str):
        return value != ""
    return True


def _field(obj, name):
    """obj.name for an Indigo object, obj[name] for a dict; _UNDEFINED when absent."""
    if isinstance(obj, dict):
        return obj.get(name, _UNDEFINED)
    try:
        return getattr(obj, name)
    except Exception:
        return _UNDEFINED


def rule_key(rule):
    """ruleKey: kind:id:cond. The cooldown is per key, so two rules on one
    device with different conditions each keep their own.

    3.78.0: everything else that decides WHEN a rule fires joins the key, so
    "above -12" and "above -5" on one freezer, or "open" and "open for 10
    minutes" on one door, are two rules: ":<state>:<limit>" for above and
    below, ":for<minutes>" for a wait, ":<mode>:<from>-<to>" for hours. A rule
    with none of them keeps the old three-part key. dashboards-alerts.js builds
    the same string."""
    key = (f"{js_str(rule.get('kind', _UNDEFINED))}:{js_str(rule.get('id', _UNDEFINED))}:"
           f"{js_str(rule.get('cond', _UNDEFINED))}")
    if rule.get("cond") in ALERT_LIMIT_CONDS:
        limit = rule.get("limit")
        if isinstance(limit, (int, float)) and not isinstance(limit, bool):
            limit = float(limit)
        key += f":{js_str(rule.get('state') or '')}:{js_str(limit)}"
    hold = rule.get("hold")
    if isinstance(hold, int) and not isinstance(hold, bool) and hold > 0:
        key += f":for{hold}"
    hours = rule.get("hours")
    if isinstance(hours, dict):
        key += f":{js_str(hours.get('mode'))}:{js_str(hours.get('from'))}-{js_str(hours.get('to'))}"
    return key


# ============================================================
# Level rules (3.78.0): numbers, waits and hours
# ============================================================

def number_of(value):
    """A finite number from a device state or a variable, else None.

    True and False are not numbers here (True > 5 would be nonsense), nor is
    empty text, NaN or infinity. A plain number written as text ("21.5", " -3 ")
    counts: variables are always text, and the REST API hands custom states
    back as text. An integer too long for a float is None, not an
    OverflowError."""
    if value is None or value is _UNDEFINED or isinstance(value, bool):
        return None
    try:
        if isinstance(value, (int, float)):
            f = float(value)
        elif isinstance(value, str):
            text = value.strip()
            if not text or not re.fullmatch(r"[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?", text):
                return None
            f = float(text)
        else:
            return None
    except (OverflowError, ValueError, TypeError):
        return None
    return f if math.isfinite(f) else None


def is_level_rule(rule):
    """True for a rule the level engine judges: above / below, or an on / off
    rule with a wait or hours. A plain on / off / change rule is not one and
    keeps the old edge path (judge_device). A "changes" rule with hours stays
    on the old path too, and only its sending is gated by the hours."""
    cond = rule.get("cond")
    if cond in ALERT_LIMIT_CONDS:
        return True
    if cond in ("on", "off"):
        return bool(rule.get("hold")) or isinstance(rule.get("hours"), dict)
    return False


def _states_get(states, key):
    if states is None or states is _UNDEFINED:
        return _UNDEFINED
    try:
        return states[key]
    except Exception:
        return _UNDEFINED


def read_level(rule, target):
    """(level, value) for a level rule against a device or a variable.

    level is True or False when the reading is known, None when it is not:
    no target, a device in error (it holds its last value, not a present one),
    a state that is missing or not a number. None never fires and never ends a
    wait or a kept-back alert; only a known reading does either. value is the
    number compared (above / below), else None."""
    if target is None:
        return None, None
    cond = rule.get("cond")
    if rule.get("kind") == "device":
        if _field(target, "enabled") is False:
            return None, None
        err = _field(target, "errorState")
        if err is not _UNDEFINED and err is not None and str(err).strip():
            return None, None
        if cond in ("on", "off"):
            # A device with no on/off state (a thermostat, a sensor without
            # SupportsOnState) is unknown, never "off" (review 16-12-2026).
            on = _field(target, "onState")
            if on is _UNDEFINED or on is None:
                return None, None
            return (_js_truthy(on) if cond == "on" else not _js_truthy(on)), None
        raw = _states_get(_field(target, "states"), rule.get("state"))
    else:
        raw = _field(target, "value")
    value = number_of(raw)
    limit = number_of(rule.get("limit"))
    if value is None or limit is None:
        return None, None
    if cond == "above":
        return value > limit, value
    if cond == "below":
        return value < limit, value
    return None, None


def number_words(value, places=2):
    """A number as a person writes it: at most two decimals (or `places`), no
    trailing zeros, never "-0". 21.0 -> "21", -12.345 -> "-12.35"."""
    text = f"{round(float(value), places):.{places}f}".rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def hold_of(rule):
    """A rule's "for" wait in whole minutes: an int above 0, else 0. A hand
    edit that left text there ("10") made every tick raise (review
    16-12-2026); rule_key reads it the same way."""
    hold = rule.get("hold")
    if isinstance(hold, bool) or not isinstance(hold, int) or hold <= 0:
        return 0
    return hold


# Plain words for the common native readings. sensorValue is a device's main
# value, which its name already says, so it gets none.
_STATE_LABELS = {"sensorValue": "", "temperatureInput1": "temperature",
                 "humidityInput1": "humidity", "curEnergyLevel": "power",
                 "accumEnergyTotal": "energy used", "batteryLevel": "battery",
                 "brightnessLevel": "brightness", "setpointHeat": "heat setpoint",
                 "setpointCool": "cool setpoint"}


def reading_label(state):
    """The reading an above / below device rule watches, in words:
    "temperatureInput1" -> "temperature", "linkQuality" -> "link quality",
    "sensorValue" -> "" (review 16-12-2026: several readings on one device gave
    alerts that differed only in their numbers)."""
    if not isinstance(state, str) or not state:
        return ""
    if state in _STATE_LABELS:
        return _STATE_LABELS[state]
    words = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", re.sub(r"[_.]+", " ", state))
    return " ".join(words.lower().split())


def _limit_and_now(limit, value):
    """(limit, reading) as words that differ whenever the numbers do: 21.004
    against 21 is "21" and "21.004", not "21" twice (review 16-12-2026); one
    too close for four decimals is "just over 21"."""
    lim, now = number_words(limit), number_words(value)
    if lim != now or value == limit:
        return lim, now
    for places in (3, 4):
        lim_p, now_p = number_words(limit, places), number_words(value, places)
        if lim_p != now_p:
            return lim_p, now_p
    return lim, f"just {'over' if value > limit else 'under'} {lim}"


def minutes_words(minutes):
    """"1 minute", "10 minutes", "1 hour", "2 hours and 30 minutes"."""
    m = int(minutes)
    if m < 60:
        return f"{m} minute{'' if m == 1 else 's'}"
    h, r = divmod(m, 60)
    text = f"{h} hour{'' if h == 1 else 's'}"
    if r:
        text += f" and {r} minute{'' if r == 1 else 's'}"
    return text


def clock_words(hhmm):
    """"22:00" -> "10pm", "06:30" -> "6:30am", "00:00" -> "midnight",
    "12:00" -> "noon". Anything else is returned as it came."""
    if not isinstance(hhmm, str) or not ALERT_HHMM_RE.match(hhmm):
        return str(hhmm)
    h, m = int(hhmm[:2]), int(hhmm[3:])
    if m == 0 and h == 0:
        return "midnight"
    if m == 0 and h == 12:
        return "noon"
    h12 = h % 12 or 12
    tail = "am" if h < 12 else "pm"
    return f"{h12}{tail}" if m == 0 else f"{h12}:{m:02d}{tail}"


def time_words(t):
    """A moment as "9:40pm" (local time)."""
    return clock_words(datetime.fromtimestamp(t).strftime("%H:%M"))


def hours_words(hours):
    """"only between 10pm and 7am", "not between 11pm and 6:30am", or ""."""
    if not isinstance(hours, dict):
        return ""
    word = "only between" if hours.get("mode") == "only" else "not between"
    return f"{word} {clock_words(hours.get('from'))} and {clock_words(hours.get('to'))}"


def in_hours(hours, when):
    """True when a rule may send at `when` (a datetime). No hours: always.
    A window whose start is after its end crosses midnight (22:00 to 07:00).
    "only" sends inside the window, "not" outside it. The start minute is
    inside, the end minute is not."""
    if not isinstance(hours, dict):
        return True
    try:
        f = int(hours["from"][:2]) * 60 + int(hours["from"][3:])
        e = int(hours["to"][:2]) * 60 + int(hours["to"][3:])
    except Exception:
        return True
    m = when.hour * 60 + when.minute
    inside = (f <= m < e) if f < e else (m >= f or m < e)
    return inside if hours.get("mode") == "only" else not inside


def level_text(rule, value, target_name=None, since=None):
    """The alert text for a level rule whose condition has just come true
    (after its wait, if it has one). `since`, when given, is when the
    condition came true: an alert kept back by the rule's hours says so.

    A rule whose name is not its device's own name (see has_own_name and the
    stored `own`) is the message itself, so only the reading and the wait are
    added to it."""
    name = js_str(rule.get("name", _UNDEFINED))
    cond = rule.get("cond")
    flag = rule.get("own")
    own = flag if isinstance(flag, bool) else has_own_name(rule, target_name)
    hold = hold_of(rule)
    wait = minutes_words(hold) if hold > 0 else ""
    if cond in ("on", "off"):
        word = "on" if cond == "on" else "off"
        if own:
            text = f"{name} (for {wait})" if wait else name
        else:
            text = f"{name} has been {word} for {wait}" if wait else f"{name} turned {word}"
    else:
        word = "above" if cond == "above" else "below"
        limit = number_of(rule.get("limit"))
        if limit is not None and value is not None:
            lim, now = _limit_and_now(limit, value)
        else:
            lim = number_words(limit) if limit is not None else "its limit"
            now = number_words(value) if value is not None else "unknown"
        # 16-12-2026: say which reading, unless the name already does.
        label = reading_label(rule.get("state")) if rule.get("kind") == "device" else ""
        if label and label.lower() in name.lower():
            label = ""
        if own:
            text = f"{name}: {label + ' ' if label else ''}now {now}" + (f", for {wait}" if wait else "")
        else:
            subject = f"{name} {label}" if label else name
            if wait:
                text = f"{subject} has been {word} {lim} for {wait} and is now {now}"
            else:
                text = f"{subject} went {word} {lim} and is now {now}"
    if since is not None:
        text += f" (since {time_words(since)})"
    return text


def device_now(dev):
    """deviceNow: {on, ui} from an Indigo device (or a dict shaped like the
    REST API's device)."""
    ui = _field(dev, "displayStateValUi")
    return {"on": _js_truthy(_field(dev, "onState")),
            "ui": "" if ui is None or ui is _UNDEFINED else js_str(ui)}


def device_text(now):
    """deviceText: the display value, or ON / OFF when there is none."""
    return now["ui"] or ("ON" if now["on"] else "OFF")


def has_own_name(rule, target_name):
    """hasOwnName: True when the rule's name is not simply the name of the
    device it watches, so somebody wrote it ("Someone is at the front door").
    Such a name is the message; "turned on" after it reads as nonsense. With no
    target name to compare (None, or not text) the answer is False, which keeps
    the old wording. Compared trimmed, cut to the length a rule name is stored
    at, and without regard to case."""
    name = rule.get("name")
    if not isinstance(name, str) or not isinstance(target_name, str):
        return False
    own, target = _name_key(name), _name_key(target_name)
    return bool(own) and bool(target) and own != target


def _name_key(text):
    return text.strip()[:ALERT_NAME_MAX].strip().lower()


def judge_device(rule, was, now, target_name=None):
    """judgeDevice: the alert text for a device rule, or None. `was` is the
    earlier reading of the same device and `now` this one (both device_now).
    `target_name` is the device's own name in Indigo: a "turns on" or "turns
    off" rule whose name differs from it shows its name alone (3.70.1).
    A rule that carries `own` (settled when it was saved, see settle_own) is
    believed over the comparison, so renaming the device later does not take
    "turned on" off a rule that was named after it."""
    if was is None or now is None:
        return None
    name, cond = js_str(rule.get("name", _UNDEFINED)), rule.get("cond")
    flag = rule.get("own")
    own = flag if isinstance(flag, bool) else has_own_name(rule, target_name)
    if cond == "on" and now["on"] and not was["on"]:
        return name if own else f"{name} turned on"
    if cond == "off" and not now["on"] and was["on"]:
        return name if own else f"{name} turned off"
    if cond == "change" and (now["on"] != was["on"] or now["ui"] != was["ui"]):
        return f"{name}: {device_text(now)}"
    return None


def settle_own(rules, have, name_of):
    """Decide once, at save time, whether each "turns on" / "turns off" device
    rule has a name of its own, and store it as `own`. Judging it on every
    firing against the device's CURRENT name meant a device renamed in Indigo
    turned "Hall Lamp turned off" into a bare "Hall Lamp".

    In order: an `own` the caller sent is kept; a rule already held with the
    same key and name keeps the `own` it has; otherwise the name is compared
    with the device's name now (`name_of(id)`). With no device name to be had
    the key is left out and judge_device falls back to comparing when it fires,
    which is also how a rule saved before this keeps working."""
    held = {}
    for h in have or []:
        if isinstance(h, dict) and isinstance(h.get("own"), bool):
            held[(rule_key(h), h.get("name"))] = h["own"]
    out = []
    for r in rules:
        r = dict(r)
        if r.get("kind") != "device" or r.get("cond") not in ALERT_LEVEL_CONDS:
            r.pop("own", None)
        elif not isinstance(r.get("own"), bool):
            r.pop("own", None)
            kept = held.get((rule_key(r), r.get("name")))
            if kept is not None:
                r["own"] = kept
            else:
                try:
                    target = name_of(r.get("id"))
                except Exception:
                    target = None
                if isinstance(target, str) and target.strip():
                    r["own"] = has_own_name(r, target)
        out.append(r)
    return out


def judge_variable(rule, was, value):
    """judgeVariable: `was` is {"val": <the earlier value as a string>}. Any
    change of value fires; the condition is not consulted (a variable rule's
    only condition is "change")."""
    if was is None:
        return None
    text = js_str(value)
    return f"{js_str(rule.get('name', _UNDEFINED))} is now {text}" if text != was["val"] else None


class Cooldown:
    """The per-rule cooldown the page's claim() kept: a key that fired less
    than `seconds` ago does not fire again. A clock that has gone backwards
    (now before the last firing) lets it fire, as the page did."""

    def __init__(self, seconds=ALERT_COOLDOWN_S):
        self.seconds = float(seconds)
        self._last = {}
        self._lock = threading.Lock()

    def claim(self, key, now):
        with self._lock:
            last = self._last.get(key)
            if last is not None and now >= last and now - last < self.seconds:
                return False
            self._last[key] = now
            # Nothing older than a day matters to a 30 s cooldown.
            if len(self._last) > 500:
                self._last = {k: t for k, t in self._last.items() if now - t < 86400}
            return True

    def until(self, key):
        """When `key` may fire again (epoch seconds), 0.0 when it may now."""
        with self._lock:
            last = self._last.get(key)
            return 0.0 if last is None else last + self.seconds

    def release(self, key, when):
        """Give back the claim made at `when`, unless a later one stands."""
        with self._lock:
            if self._last.get(key) == when:
                del self._last[key]

    def mark(self, key, now):
        """Note that `key` fired at `now`, whether or not it asked first."""
        with self._lock:
            self._last[key] = now


def plausible_email(text):
    return (isinstance(text, str) and 3 <= len(text) <= ALERT_EMAIL_MAX
            and _EMAIL_RE.match(text) is not None)


def clean_link_base(text):
    """The address a recording link opens at, tidied, or None if it is not
    one: "https://house.example:8176/" -> "https://house.example:8176"."""
    if not isinstance(text, str):
        return None
    t = text.strip().rstrip("/")
    if not LINK_BASE_RE.fullmatch(t):
        return None
    from urllib.parse import urlsplit
    host = (urlsplit(t).hostname or "").lower()
    # This Mac's own name for itself opens nothing on a phone.
    if (host in ("localhost", "0.0.0.0", "::", "::1") or host.startswith("127.")
            or host.endswith(".localhost")):
        return None
    return t


def recording_link(base, host, t):
    """The Recordings page at one camera and moment (epoch t, this Mac's
    clock, which is the house's), or "" without an address. `at` carries the
    moment itself, so the hour the clocks go back twice is not mistaken;
    date and seen keep the link readable and serve an older page."""
    from urllib.parse import quote
    if not base or not host:
        return ""
    at = datetime.fromtimestamp(t)
    return (f"{base}{RECORDINGS_PAGE}?camera={quote(str(host), safe='')}"
            f"&date={at.strftime('%Y-%m-%d')}&seen={at.strftime('%H:%M:%S')}&at={int(t)}")


def _rules_rev(store):
    """The stored revision of the alert rules, 0 when it is missing or not a
    whole number. A hand edit that left text there raised in both the read
    and the save, as a bare server error (review 26-11-2026)."""
    try:
        raw = (store or {}).get("alertRulesRev")
        return 0 if isinstance(raw, bool) else int(raw or 0)
    except (TypeError, ValueError):
        return 0


def validate_rules(rules, default_channels):
    """(clean, errors) for a list of rules sent by a page or an old browser.

    Each rule: {kind, id, cond, name, enabled?, channels?, email?, own?} and,
    from 3.78.0, state? and limit? (above / below), hold? (whole minutes, a
    "for" wait on on / off / above / below), hours? ({mode: only|not, from,
    to} as HH:MM), priority? (-1, 0 or 1, Pushover only) and sound? (a
    Pushover sound name). A rule with no `channels` key gets
    `default_channels` (how a rule moved from a browser, which never had
    channels, is given some). Anything else malformed is an error naming the
    rule; nothing is saved while there is one. A key that does not apply to
    the rule's condition is dropped, not refused."""
    errors = []
    if not isinstance(rules, list):
        return [], ["rules must be a list"]
    if len(rules) > ALERT_RULES_MAX:
        return [], [f"at most {ALERT_RULES_MAX} rules can be kept (this list has {len(rules)})"]
    clean, seen = [], {}
    for i, r in enumerate(rules):
        where = f"rule {i + 1}"
        if not isinstance(r, dict):
            errors.append(f"{where} must be an object")
            continue
        kind = r.get("kind")
        if kind not in ALERT_KINDS:
            errors.append(f"{where}: kind must be device or variable")
            continue
        rid = r.get("id")
        if isinstance(rid, bool) or not isinstance(rid, int) or rid <= 0:
            errors.append(f"{where}: id must be a whole Indigo {kind} id")
            continue
        cond = r.get("cond")
        if cond not in ALERT_CONDS[kind]:
            errors.append(f"{where}: condition must be one of {', '.join(ALERT_CONDS[kind])}"
                          f" for a {kind}")
            continue
        name = r.get("name")
        if not isinstance(name, str) or not name.strip():
            errors.append(f"{where}: name must be some text")
            continue
        enabled = r.get("enabled", True)
        if not isinstance(enabled, bool):
            errors.append(f"{where}: enabled must be true or false")
            continue
        own = r.get("own")
        if own is not None and not isinstance(own, bool):
            errors.append(f"{where}: own must be true or false")
            continue
        if "channels" in r:
            chans = r.get("channels")
            if not isinstance(chans, list) or any(c not in ALERT_CHANNELS for c in chans):
                errors.append(f"{where}: channels must be a list drawn from "
                              f"{', '.join(ALERT_CHANNELS)}")
                continue
            chans = [c for c in ALERT_CHANNELS if c in chans]
            if not chans:
                errors.append(f"{where}: choose at least one way to be told")
                continue
        else:
            chans = list(default_channels)
        email = r.get("email")
        if email is not None and email != "":
            if not plausible_email(email.strip() if isinstance(email, str) else email):
                errors.append(f"{where}: {str(email)[:60]!r} does not look like an email address")
                continue
            email = email.strip()
        else:
            email = ""
        extra, why = _validate_level_fields(r, kind, cond)
        if why:
            errors.append(f"{where}: {why}")
            continue
        key = rule_key(dict({"kind": kind, "id": rid, "cond": cond}, **extra))
        if key in seen:
            more = any(k in extra for k in ("limit", "hold", "hours"))
            errors.append(f"{where} repeats rule {seen[key] + 1} (same {kind} and condition"
                          f"{', limit, wait and hours' if more else ''})")
            continue
        seen[key] = i
        item = {"kind": kind, "id": rid, "cond": cond, "name": name.strip()[:ALERT_NAME_MAX],
                "enabled": enabled, "channels": chans}
        item.update(extra)
        camera = r.get("pushCamera")
        if camera:
            if (not isinstance(camera, str) or not CAMERA_HOST_RE.fullmatch(camera)
                    or kind != "device" or cond != "on" or is_level_rule(item)):
                errors.append(f"{where}: a live camera needs an immediate rule for turns on")
                continue
            # Kept while Pushover is unticked, so ticking it again brings the
            # picture back. Refusing it meant Pushover could not be unticked.
            item["pushCamera"] = camera
        if email:
            item["email"] = email
        if isinstance(own, bool) and kind == "device" and cond in ALERT_LEVEL_CONDS:
            item["own"] = own
        clean.append(item)
    return clean, errors


def _validate_level_fields(r, kind, cond):
    """({state?, limit?, hold?, hours?, priority?, sound?}, "") for the 3.78.0
    keys of one rule, or ({}, why) when one is malformed. Defaults are left
    out of the stored rule, so a rule that uses none of them is stored exactly
    as before 3.78.0."""
    out = {}
    if cond in ALERT_LIMIT_CONDS:
        limit = r.get("limit")
        if isinstance(limit, bool) or not isinstance(limit, (int, float)) \
                or number_of(limit) is None or abs(limit) > ALERT_LIMIT_MAX:
            return {}, f"a limit must be a number between -{ALERT_LIMIT_MAX:.0f} and {ALERT_LIMIT_MAX:.0f}"
        out["limit"] = int(limit) if isinstance(limit, int) else float(limit)
        if kind == "device":
            state = r.get("state")
            if not isinstance(state, str) or not ALERT_STATE_RE.match(state):
                return {}, "choose which of the device's readings to compare (a state name)"
            out["state"] = state
    hold = r.get("hold", 0)
    if hold is None:
        hold = 0
    if isinstance(hold, bool) or not isinstance(hold, int) or not 0 <= hold <= ALERT_HOLD_MAX_MIN:
        return {}, f"'for' must be a whole number of minutes from 0 to {ALERT_HOLD_MAX_MIN}"
    if hold and cond not in ALERT_LEVEL_CONDS:
        return {}, "'for' needs a condition that stays true (on, off, above or below), not 'changes'"
    if hold:
        out["hold"] = hold
    hours = r.get("hours")
    if hours is not None:
        if not isinstance(hours, dict) or hours.get("mode") not in ALERT_HOURS_MODES:
            return {}, "hours must say only between or not between"
        fr, to = hours.get("from"), hours.get("to")
        if not (isinstance(fr, str) and ALERT_HHMM_RE.match(fr)
                and isinstance(to, str) and ALERT_HHMM_RE.match(to)):
            return {}, "hours must be two times written as HH:MM"
        if fr == to:
            return {}, "the hours must start and end at different times"
        out["hours"] = {"mode": hours["mode"], "from": fr, "to": to}
    priority = r.get("priority", 0)
    if priority is None:
        priority = 0
    if isinstance(priority, bool) or priority not in ALERT_PRIORITIES:
        return {}, "priority must be -1 (quiet), 0 (normal) or 1 (high)"
    if priority:
        out["priority"] = int(priority)
    sound = r.get("sound")
    if sound is not None and sound != "":
        if sound not in ALERT_SOUNDS:
            return {}, f"{str(sound)[:30]!r} is not a Pushover sound"
        if sound != ALERT_SOUND_DEFAULT:
            out["sound"] = sound
    return out, ""


# ============================================================
# The mixin
# ============================================================

class AlertsMixin:

    # --------------------------------------------------------
    # State
    # --------------------------------------------------------
    def _alerts(self):
        """The alert engine's state, built on first use so a callback or a
        handler can never race startup()."""
        st = self.__dict__.get("_alert_store")
        if st is None:
            st = self.__dict__["_alert_store"] = {
                "lock":     threading.RLock(),
                "index":    {},                    # ("device", id) -> [rule, ...]
                "cooldown": Cooldown(),
                "camera_push": Cooldown(CAMERA_PUSH_GAP_S),
                "camera_failed": Cooldown(CAMERA_FAILED_GAP_S),     # by rule: its own last failure
                "firings":  collections.deque(maxlen=ALERT_FIRINGS_MAX),
                "seq":      0,
                "queue":    queue.Queue(),
                "thread":   None,
                "stop":     threading.Event(),
                "warned":   {},                    # (channel, reason) -> last WARNING time
                "failing":  set(),                 # channels whose last attempt failed
                "var_sub":  False,
                # 3.78.0, level rules: rule_key -> rule, and rule_key ->
                # {on, since, done, owed} (see _alert_level_seen).
                "level_rules": {},
                "level":    {},
                "gen":      {},
                "last_tick": 0.0,
            }
            self._alert_reindex(st, seed=False)
        return st

    def _alert_rules(self):
        rules = (getattr(self, "cfg_store", None) or {}).get("alertRules")
        return [r for r in rules if isinstance(r, dict)] if isinstance(rules, list) else []

    def _alerts_active(self):
        return (getattr(self, "cfg_store", None) or {}).get("alertsActive") is not False

    def _alert_reindex(self, st=None, seed=True):
        """Rebuild the lookup the callbacks use: enabled rules by target.
        Empty while the master switch is off, so a callback costs one dict miss.

        3.78.0: also the level rules by key. A rule that has gone (removed,
        paused, changed, or every rule switched off) takes its remembered
        state with it, and the rest are read once on the worker (`seed`), so
        a rule added while its condition is already true starts its wait now
        and a plain "goes above" rule stays quiet until the next crossing."""
        st = st or self._alerts()
        index, levels = {}, {}
        self._alert_camera_hosts = self._alert_camera_map()
        if self._alerts_active():
            for r in self._alert_rules():
                if r.get("enabled", True) is not False:
                    index.setdefault((r.get("kind"), r.get("id")), []).append(r)
                    if is_level_rule(r):
                        levels[rule_key(r)] = r
        with st["lock"]:
            st["index"] = index
            st["level_rules"] = levels
            gone = [k for k in st["level"] if k not in levels]
            for k in gone:
                del st["level"][k]
                st["gen"][k] = st["gen"].get(k, 0) + 1
        if any(k[0] == "variable" for k in index):
            self._alert_subscribe_variables(st)
        if seed and levels:
            self._alert_enqueue(st, ("seed",))
        elif seed and gone:
            self._alert_enqueue(st, ("state",))

    def _alert_subscribe_variables(self, st=None):
        """Variable changes reach the plugin only once it subscribes, and every
        variable write in the house then costs a callback, so this waits for
        the first variable rule. There is no unsubscribe; a restart drops it."""
        st = st or self._alerts()
        if st["var_sub"]:
            return
        try:
            indigo.variables.subscribeToChanges()
            st["var_sub"] = True
        except Exception as exc:
            log(f"[Alerts] could not subscribe to variable changes, so variable rules will "
                f"not fire: {exc}", level="WARNING")

    # --------------------------------------------------------
    # Callbacks (Indigo's thread: in memory only, never raises)
    # --------------------------------------------------------
    # Why callbacks and not a poll: Indigo hands the plugin both the old and
    # the new copy of a device on every change (deviceUpdated), which is
    # exactly the "earlier reading" the page's poll had to keep for itself,
    # and it arrives the moment the change happens rather than up to 3 s (10 s
    # for variables) later. The plugin already subscribes to device changes
    # for the changedSince ledger, so device rules add no traffic at all. A
    # poll would miss an on-then-off inside one period, and cost a walk of
    # every watched device on the loop whether anything moved or not.

    def _alert_device_changed(self, orig_dev, new_dev):
        try:
            st = self._alerts()
            rules = st["index"].get(("device", getattr(new_dev, "id", None)))
            if not rules:
                return
            # A disabled device is skipped quietly, and so is the change that
            # disables or re-enables one: that is not the thing itself moving.
            if not getattr(new_dev, "enabled", True) or not getattr(orig_dev, "enabled", True):
                return
            was, now = device_now(orig_dev), device_now(new_dev)
            t = time.time()
            name = getattr(new_dev, "name", None)
            # Every rule on the device is judged against the SAME earlier
            # reading, so "turns off" beside "turns on" fires too.
            for r in rules:
                if is_level_rule(r):
                    # A level rule reads its own state, which may move while
                    # onState and the display value stay put.
                    self._alert_level_seen(st, r, read_level(r, orig_dev)[0],
                                           read_level(r, new_dev), name, t)
                    continue
                # A detection can refresh lastDetection while the sensor stays on.
                # Only a new sighting, not a stream heartbeat, should alert again.
                if r.get("pushCamera") and was and now and was["on"] and now["on"]:
                    seen = _states_get(_field(new_dev, "states"), "lastDetection")
                    if seen and seen is not _UNDEFINED and seen != _states_get(
                            _field(orig_dev, "states"), "lastDetection"):
                        text = judge_device(r, dict(was, on=False), now, name) or r["name"]
                        self._alert_fire(st, r, text, t, repeat_push=True)
                    continue
                if was == now:
                    continue             # a state write that changed nothing we judge
                text = judge_device(r, was, now, name)
                if text:
                    self._alert_fire(st, r, text, t)
        except Exception as exc:          # never into Indigo's callback
            self._alert_callback_fault(exc)

    def _alert_variable_changed(self, orig_var, new_var):
        try:
            st = self._alerts()
            rules = st["index"].get(("variable", getattr(new_var, "id", None)))
            if not rules:
                return
            before = getattr(orig_var, "value", None)
            after = getattr(new_var, "value", None)
            was = {"val": js_str(before)}
            if was["val"] == js_str(after):
                return                   # a rename, or the same value written again
            t = time.time()
            for r in rules:
                if is_level_rule(r):
                    self._alert_level_seen(st, r, read_level(r, orig_var)[0],
                                           read_level(r, new_var), getattr(new_var, "name", None), t)
                    continue
                text = judge_variable(r, was, after)
                if text:
                    self._alert_fire(st, r, text, t)
        except Exception as exc:
            self._alert_callback_fault(exc)

    def _alert_callback_fault(self, exc):
        try:
            if not self.__dict__.get("_alert_cb_logged"):
                self.__dict__["_alert_cb_logged"] = True
                log(f"[Alerts] a change could not be judged against the alert rules: "
                    f"{type(exc).__name__}: {exc}", level="WARNING")
            else:
                self.logger.debug(f"[Alerts] judge failed again: {exc}")
        except Exception:
            pass

    def _alert_fire(self, st, rule, text, t, cool=True, at=None, repeat_push=False):
        """Record one firing and hand its delivery to the worker. In memory
        only: this runs on the callback thread.

        3.78.0: outside the rule's hours the firing is recorded with no
        channels and `held` set, so it shows in the recent list as kept back
        and no page raises it. A kept-back alert sent later, when the hours
        begin, passes cool=False: the 30 s cooldown is for chattering
        sensors, not for a message that has been waiting.

        Review 16-12-2026: a rule that is not a level rule is never
        sent later, so its row says "not sent", not "kept back". Either way a
        rule keeps one such row: a newer one replaces it, so a busy sensor
        outside its hours cannot push real alerts off the list."""
        camera = rule.get("pushCamera")
        if not repeat_push and cool and not st["cooldown"].claim(rule_key(rule), t):
            if not camera:
                return None
            repeat_push = True
        try:
            allowed = in_hours(rule.get("hours"), datetime.fromtimestamp(t))
        except Exception:
            allowed = True
        chans = ([c for c in (rule.get("channels") or []) if c in ALERT_CHANNELS]
                 if allowed else [])
        if repeat_push:
            chans = [ch for ch in chans if ch == "pushover"]
            if not chans:
                return None
        # 3.96.0: the recording at the moment it happened (`at`: when a
        # level rule's condition began), not when the alert went out.
        link = self._alert_recording_link(rule, at or t)
        with st["lock"]:
            # The first detection wins immediately. Only Pushover shares this
            # window. Each browser or email rule still sees its own recording.
            # A rule whose own push has just failed waits out the gap, so a
            # stopped Pushover is not tried at every sighting.
            if camera and "pushover" in chans and (
                    st["camera_failed"].until(rule_key(rule)) > t
                    or not st["camera_push"].claim(camera, t)):
                chans.remove("pushover")
                if not chans:
                    return None
            st["seq"] = max(st["seq"] + 1, int(t * 1000))
            firing = {"seq": st["seq"], "t": t, "key": rule_key(rule), "text": text,
                      "kind": rule.get("kind"), "id": rule.get("id"),
                      "name": rule.get("name"), "cond": rule.get("cond"),
                      "channels": chans, "delivered": [], "failed": [],
                      "pending": any(c != "browser" for c in chans)}
            if not allowed:
                firing["held"] = ALERT_HELD_REASON if is_level_rule(rule) else ALERT_SKIPPED_REASON
                older = [f for f in st["firings"] if f.get("held") and f.get("key") == firing["key"]]
                for f in older:
                    st["firings"].remove(f)
            if rule.get("priority") in (-1, 1):
                firing["priority"] = rule["priority"]
            if rule.get("sound") in ALERT_SOUNDS:
                firing["sound"] = rule["sound"]
            if camera and "pushover" in chans:
                firing["pushCamera"] = camera
            if link:
                firing["link"] = link
            st["firings"].appendleft(firing)
        if firing["pending"]:
            self._alert_enqueue(st, ("fire", firing, rule.get("email") or ""))
        else:
            self._alert_enqueue(st, ("save",))
        return firing

    # --------------------------------------------------------
    # Level rules (3.78.0)
    # --------------------------------------------------------
    # Each level rule keeps one small record, st["level"][rule_key]:
    #   {"on": False}                      its condition is known to be false
    #   {"on": True, "since": t,           true since t (when it was first seen
    #    "done": bool, "owed": bool}       true); done = told (or kept back);
    #                                      owed = kept back by its hours and
    #                                      still to be sent when they begin
    #   "quiet": True                      (16-12-2026) first seen already true,
    #                                      so marked done with nothing sent
    #   "until": t                         (16-12-2026) owed because the rule's
    #                                      30 s cooldown had not run out; the
    #                                      tick sends it from t if still so
    # No record means nothing is known yet. A reading that is not known
    # (None) changes nothing: it neither fires, nor ends a wait, nor clears a
    # kept-back alert. Only a known false reading ends an episode.
    #
    # Every change to a record bumps st["gen"][key]. The worker reads Indigo
    # outside the lock, so the seed and the tick note the count first and act
    # only if no callback has changed the record meanwhile (review 10-12-2026).
    # A record is marked told under the lock BEFORE its alert is queued, so the
    # worker always saves the told state first, and a stop mid-delivery cannot
    # make a restart send it again.

    @staticmethod
    def _level_told(rule, t):
        """The `owed` flag for an alert sent now: kept back by its hours."""
        try:
            return not in_hours(rule.get("hours"), datetime.fromtimestamp(t))
        except Exception:
            return False

    def _level_set(self, st, key, entry):
        """Replace a record and bump its count. Call with st["lock"] held."""
        st["level"][key] = entry
        st["gen"][key] = st["gen"].get(key, 0) + 1

    def _alert_level_seen(self, st, rule, was_level, now_pair, target_name, t):
        """A level rule's device or variable has changed. Callback thread:
        in memory only (the record is saved by the worker)."""
        level, value = now_pair
        if level is None:
            return
        key = rule_key(rule)
        hold = hold_of(rule)
        fire = changed = False
        with st["lock"]:
            if key not in st["level_rules"]:
                return
            entry = st["level"].get(key)
            if level is False:
                if entry is None or entry.get("on") or entry.get("owed"):
                    self._level_set(st, key, {"on": False})
                    changed = True
            elif entry is not None and entry.get("on"):
                pass                     # still true: the episode goes on
            elif entry is None and was_level is True:
                # First sight, and it was already true before this change: not
                # a new episode, so a plain rule stays quiet. A rule with a
                # wait starts counting from now.
                self._level_set(st, key, self._first_sight(t, hold))
                changed = True
            elif hold == 0 and not self._level_told(rule, t) \
                    and not st["cooldown"].claim(key, t):
                # Review 16-12-2026: a new episode inside the
                # rule's 30 s cooldown, so a reading hovering at its limit
                # cannot send one alert per crossing. Not swallowed: it is
                # owed, and the tick sends it once the 30 s have passed if
                # the reading is still so.
                self._level_set(st, key, {"on": True, "since": t, "done": True, "owed": True,
                                          "until": st["cooldown"].until(key)})
                changed = True
            else:
                fire = hold == 0
                self._level_set(st, key, {"on": True, "since": t, "done": fire,
                                          "owed": fire and self._level_told(rule, t)})
                changed = True
        if fire:
            self._alert_level_send_safe(st, rule, value, target_name, t)
        elif changed:
            self._alert_enqueue(st, ("state",))

    @staticmethod
    def _first_sight(t, hold):
        """The record for a rule first seen already true: a wait counts from
        now, a plain rule is marked done with nothing sent (`quiet`, so the
        page does not say it was told; review 16-12-2026)."""
        if hold:
            return {"on": True, "since": t, "done": False, "owed": False}
        return {"on": True, "since": t, "done": True, "owed": False, "quiet": True}

    def _alert_level_send(self, st, rule, value, target_name, t, since=None):
        """Record and queue a level rule's alert. Its record is already marked.
        The cooldown is never asked here: it once swallowed a kept-back alert
        for good (review 10-12-2026). A fresh episode asks it before it gets
        here (_alert_level_seen) and waits, owed, if it must. Every send is
        noted in it, so the next fresh episode waits its 30 s. `since` is
        given for a kept-back alert now being sent."""
        st["cooldown"].mark(rule_key(rule), t)
        began = since
        if began is None:
            began = (st["level"].get(rule_key(rule)) or {}).get("since")
        return self._alert_fire(st, rule, level_text(rule, value, target_name, since), t, cool=False,
                                at=began)

    def _alert_read_now(self, rule):
        """(level, value, name) for a rule's device or variable as it is now.
        Worker thread. (None, None, None) when it cannot be read."""
        try:
            if rule.get("kind") == "device":
                target = indigo.devices[rule.get("id")]
            else:
                target = indigo.variables[rule.get("id")]
        except Exception:
            return None, None, None
        try:
            level, value = read_level(rule, target)
        except Exception:
            return None, None, None
        return level, value, getattr(target, "name", None)

    def _alert_seed_levels(self, st):
        """Read every level rule's device or variable once (worker thread),
        after startup or a save. A rule with no record yet that is already
        true starts an episode: a rule with a wait counts from now, a plain
        one is marked told, so saving a rule (or restarting) never sends an
        alert for something that was already so. A rule whose record says
        false and that is now true became true while nobody was watching (the
        plugin was stopped), which is a real new episode."""
        with st["lock"]:
            rules = dict(st["level_rules"])
            gens = {k: st["gen"].get(k, 0) for k in rules}
        now = time.time()
        fire = []
        for key, rule in rules.items():
            level, value, name = self._alert_read_now(rule)
            if level is None:
                continue
            hold = hold_of(rule)
            with st["lock"]:
                if key not in st["level_rules"] or st["gen"].get(key, 0) != gens[key]:
                    continue             # a callback has had its say since
                cur = st["level"].get(key)
                if level is False:
                    if cur is None or cur.get("on") or cur.get("owed"):
                        self._level_set(st, key, {"on": False})
                elif cur is None:
                    self._level_set(st, key, self._first_sight(now, hold))
                elif not cur.get("on"):
                    self._level_set(st, key, {"on": True, "since": now, "done": hold == 0,
                                              "owed": hold == 0 and self._level_told(rule, now)})
                    if hold == 0:
                        fire.append((rule, value, name))
        self._save_alert_state()
        for rule, value, name in fire:
            self._alert_level_send_safe(st, rule, value, name, now)

    def _alert_tick(self, st, now=None):
        """Worker thread, every ALERT_TICK_S: send the alert of every rule
        whose wait has run out with its condition still true, and every
        kept-back alert whose hours have begun with its condition still true.
        Each is read again first: a false reading ends the episode, an unknown
        one leaves it to be looked at on the next tick."""
        now = time.time() if now is None else now
        with st["lock"]:
            st["last_tick"] = now
            work = []
            for key, e in st["level"].items():
                rule = st["level_rules"].get(key)
                if rule is None or not e.get("on"):
                    continue
                hold = hold_of(rule)
                due = (not e.get("done") and hold > 0 and now >= e.get("since", now) + hold * 60)
                if due or e.get("owed"):
                    work.append((key, rule, dict(e), st["gen"].get(key, 0)))
        if not work:
            return 0
        changed = 0
        send = []
        when = datetime.fromtimestamp(now)
        for key, rule, e, gen in work:
            if e.get("owed") and (not in_hours(rule.get("hours"), when)
                                  or now < (e.get("until") or 0)):
                continue
            level, value, name = self._alert_read_now(rule)
            if level is None:
                continue
            with st["lock"]:
                # A callback changed it meanwhile (ended it, or began another).
                if st["gen"].get(key, 0) != gen or key not in st["level_rules"]:
                    continue
                changed += 1
                if level is False:
                    self._level_set(st, key, {"on": False})
                    continue
                self._level_set(st, key, {"on": True, "since": e.get("since", now), "done": True,
                                          "owed": self._level_told(rule, now)})
            send.append((rule, value, name, e.get("since") if e.get("owed") else None))
        if changed:
            self._save_alert_state()
        sent = 0
        for rule, value, name, since in send:
            if self._alert_level_send_safe(st, rule, value, name, now, since=since):
                sent += 1
        return sent

    def _alert_level_send_safe(self, st, rule, value, name, t, since=None):
        """_alert_level_send for the worker's batches: one that fails is
        marked owed again, so it is tried on the next tick, and does not stop
        the rest (second review 10-12-2026). Logged once per rule."""
        try:
            self._alert_level_send(st, rule, value, name, t, since=since)
            st.get("send_failed", set()).discard(rule_key(rule))
            return True
        except Exception as exc:
            key = rule_key(rule)
            with st["lock"]:
                e = st["level"].get(key)
                if e and e.get("on"):
                    e["owed"] = True
                    if since is None:
                        e["since"] = e.get("since", t)
                failed = st.setdefault("send_failed", set())
                first = key not in failed
                failed.add(key)
            self._alert_enqueue(st, ("state",))      # the owed mark, to disk
            if first:
                try:
                    log(f"[Alerts] the alert for {rule.get('name')!r} could not be made "
                        f"({type(exc).__name__}: {exc}); it is tried again every few seconds",
                        level="WARNING")
                except Exception:
                    pass
            return False

    # --------------------------------------------------------
    # The worker (all sending and file writing happens here)
    # --------------------------------------------------------
    def _alert_enqueue(self, st, job):
        th = st["thread"]
        if th is None or not th.is_alive():
            self._start_alert_worker()
        st["queue"].put(job)

    def _start_alert_worker(self):
        st = self._alerts()
        with st["lock"]:
            th = st["thread"]
            if th is not None and th.is_alive():
                return
            st["stop"].clear()
            th = st["thread"] = threading.Thread(target=self._alert_worker_main, args=(st,),
                                                 name="dashboards-alerts", daemon=True)
        th.start()

    def _stop_alert_worker(self):
        """Wake the worker and wait a second at most (the shutdown budget).
        Deliveries still queued are not sent now: the plugin is going away.
        A level rule's one is left owed, to be sent after the restart."""
        st = self.__dict__.get("_alert_store")
        if not st:
            return
        st["stop"].set()
        st["queue"].put(None)
        th = st["thread"]
        if th is not None and th.is_alive():
            th.join(timeout=1.0)
        st["thread"] = None
        # 3.78.0: an alert still queued is not sent now. A level rule's record
        # was marked told before it was queued, so mark it owed instead: after
        # the restart the tick sends it, "(since ...)", if it is still so
        # (second review 10-12-2026). The firing itself stays pending, which
        # the load turns into "the plugin stopped before it was sent".
        # Review 16-12-2026: any job drained, or any firing still
        # pending, is saved too, not only a queued "fire": a queued "save"
        # for a kept-back or browser-only firing was thrown away.
        unsent = drained = 0
        while True:
            try:
                job = st["queue"].get_nowait()
            except queue.Empty:
                break
            if not job:
                continue
            drained += 1
            if job[0] != "fire":
                continue
            unsent += 1
            key = job[1].get("key")
            with st["lock"]:
                e = st["level"].get(key)
                # Only the episode that queued it (marked told): a newer one
                # still in its wait keeps its wait.
                if key in st["level_rules"] and e and e.get("on") and e.get("done"):
                    e["owed"] = True
        with st["lock"]:
            pending = any(f.get("pending") for f in st["firings"])
        try:
            if unsent or drained or pending:
                self._save_alert_firings()
            if st["level"]:
                self._save_alert_state()
        except Exception:
            pass

    def _alert_worker_main(self, st):
        while True:
            # 3.78.0: a timed wait, so a level rule's wait runs out and a
            # kept-back alert goes when its hours begin even when nothing else
            # is happening. With no level rules a tick is one dict walk.
            try:
                job = st["queue"].get(timeout=ALERT_TICK_S)
            except queue.Empty:
                job = ("tick",)
            if job is None or st["stop"].is_set():
                # Review 16-12-2026: a real job taken after the stop
                # was asked for goes back on the queue, where the stop's drain
                # marks it owed. Dropped here, it was lost for good.
                if job is not None and job[0] != "tick":
                    st["queue"].put(job)
                return
            try:
                self._alert_run_job(st, job)
                if job[0] != "tick" and time.time() - st.get("last_tick", 0.0) >= ALERT_TICK_S:
                    self._alert_tick(st)
            except Exception as exc:       # one bad job must not end the worker
                self._alert_job_fault(st, exc)

    def _alert_job_fault(self, st, exc):
        """A job that failed: a WARNING once per fault per ALERT_WARN_GAP_S,
        as one that fails on every tick would otherwise log every five
        seconds (review 16-12-2026)."""
        try:
            what = f"{type(exc).__name__}: {exc}"[:300]
            now = time.time()
            with st["lock"]:
                seen = st.setdefault("job_warned", {})
                last = seen.get(what)
                loud = last is None or now - last >= ALERT_WARN_GAP_S
                if loud:
                    seen[what] = now
                    if len(seen) > 100:
                        st["job_warned"] = {k: v for k, v in seen.items() if now - v < ALERT_WARN_GAP_S}
            if loud:
                log(f"[Alerts] delivery job failed: {what} (said once per half hour)",
                    level="WARNING")
            else:
                self.logger.debug(f"[Alerts] delivery job failed again: {what}")
        except Exception:
            pass

    def _alert_run_job(self, st, job):
        kind = job[0]
        if kind == "fire":
            _, firing, email = job
            # A level rule's record is already marked told: write it before
            # the slow send, so a stop part-way cannot repeat it on restart.
            if st["level"]:
                self._save_alert_state()
            wanted = [c for c in firing["channels"] if c != "browser"]
            results = self._alert_deliver(wanted, firing["text"], email=email, rule=firing)
            if firing.get("pushCamera") and not results["pushover"]["ok"]:
                # Nothing went, so another sensor on this view may try at once.
                st["camera_failed"].mark(firing["key"], firing["t"])
                st["camera_push"].release(firing["pushCamera"], firing["t"])
            with st["lock"]:
                firing["delivered"] = [c for c in wanted if results[c]["ok"]]
                firing["failed"] = [{"channel": c, "reason": results[c]["reason"]}
                                    for c in wanted if not results[c]["ok"]]
                firing["pending"] = False
                # The key or the address may be in the IndigoSecrets.py that
                # could not be read at the start (3.109.1). A rule that keeps a
                # record (a number, a wait or hours) has it saved as owed, and
                # the start after the file is put right sends it, if what it
                # was about is still so. A plain one is only listed as not sent.
                unsent, key = st.setdefault("unsent", {}), firing.get("key")
                was = unsent.pop(key, None)
                rec = st["level"].get(key) or {}
                if (self._no_secrets_at_start and wanted and not firing["delivered"]
                        and rec.get("on") and rec.get("done")):
                    unsent[key] = rec.get("since")
                changed = key in unsent or was is not None
            self.logger.debug(f"[Alerts] fired: {firing['text']} "
                              f"(sent: {', '.join(firing['delivered']) or 'none'})")
            self._save_alert_firings()
            if changed:
                self._save_alert_state()
        elif kind == "save":
            self._save_alert_firings()
            if st["level"]:
                self._save_alert_state()
        elif kind == "tick":
            self._alert_tick(st)
        elif kind == "seed":
            self._alert_seed_levels(st)
        elif kind == "state":
            self._save_alert_state()
        elif kind == "test":
            _, channels = job
            results = self._alert_deliver(channels, ALERT_TEST_TEXT, test=True)
            self._alert_log_test(results)

    # --------------------------------------------------------
    # Delivery
    # --------------------------------------------------------
    def _alert_title(self):
        site = str((getattr(self, "cfg_store", None) or {}).get("siteName") or "").strip()
        return site or "Dashboards"

    def _alert_deliver(self, channels, text, email="", rule=None, test=False):
        """Send `text` over each channel in turn. Returns {channel: {"ok", "reason"}}.
        Never raises; one channel failing never stops the next."""
        results = {}
        for ch in channels:
            try:
                if ch == "pushover":
                    ok, reason = self._alert_send_pushover(text, rule=rule)
                elif ch == "email":
                    ok, reason = self._alert_send_email(text, email, rule=rule)
                elif ch == "browser":
                    ok, reason = True, "raised by the open pages"
                else:
                    ok, reason = False, "unknown channel"
            except Exception as exc:        # belt: each sender already catches
                ok, reason = False, f"{type(exc).__name__}: {exc}"
            results[ch] = {"ok": bool(ok), "reason": reason or ""}
            if ch != "browser":
                self._alert_note_result(ch, ok, reason, test=test)
        return results

    def _alert_link_base(self):
        """(address, where from) for recording links: the Alerts page's
        setting, else the configured Indigo address unless it is this Mac's
        own, else this Mac's LAN address; ("", "none") when there is none."""
        saved = clean_link_base((getattr(self, "cfg_store", None) or {}).get("alertLinkBase") or "")
        if saved:
            return saved, "saved"
        api = clean_link_base(str(getattr(self, "api_url", "") or ""))     # loopback refused there
        if api:
            return api, "indigo"
        try:
            lan = clean_link_base(self._lan_origin() or "")
        except Exception:
            lan = None
        return (lan, "lan") if lan else ("", "none")

    def _alert_camera_map(self):
        """{device id: camera address} for the device rules whose device sits
        at one of the dashboards' cameras. Read from Indigo when the rules
        change (in _alert_reindex), so a firing needs no server call. A
        camera the Synology does not record (the doorbell here) is kept: its
        link opens every camera's day, which the Recordings page does for a
        camera it has no recordings for."""
        out = {}
        try:
            cams = {c.get("host") for c in (getattr(self, "cameras", None) or ()) if c.get("host")}
            if not cams:
                return out
            for r in self._alert_rules():
                if r.get("kind") != "device":
                    continue
                try:
                    dev = indigo.devices[int(r.get("id"))]
                except Exception:
                    continue
                host = str(getattr(dev, "address", "") or "").strip()
                if host in cams:
                    out[int(r.get("id"))] = host
        except Exception as exc:
            self.logger.debug(f"[Alerts] camera map not built: {exc}")
        return out

    def _alert_recording_link(self, rule, t):
        """The Recordings link for a firing of this rule at moment t, or "".
        Only a device rule on a device at one of the cameras, and only while
        recordings are set up. Memory only (the map is built in
        _alert_reindex): this runs on Indigo's callback thread."""
        try:
            if rule.get("kind") != "device" or not self._ss_enabled():
                return ""
            host = (getattr(self, "_alert_camera_hosts", None) or {}).get(int(rule.get("id")))
            if not host:
                return ""
            base, _src = self._alert_link_base()
            return recording_link(base, host, t)
        except Exception:
            return ""

    def _alert_pushover_user(self):
        return str(getattr(self, "pushover_user", "") or "").strip()

    def _alert_pushover_plugin(self):
        """(plugin, "") when the Pushover plugin can take a message now, else
        (None, why). Enabled AND running, as Log_Error_Watch.py insists: an
        enabled plugin that has crashed swallows executeAction without a word."""
        try:
            plug = indigo.server.getPlugin(PUSHOVER_PLUGIN_ID)
        except Exception as exc:
            return None, f"Pushover plugin unavailable ({type(exc).__name__})"
        if not plug:
            return None, "Pushover plugin not installed"
        try:
            enabled = bool(plug.isEnabled())
        except Exception:
            enabled = False
        if not enabled:
            return None, "Pushover plugin not enabled"
        try:
            running = bool(plug.isRunning())
        except Exception:
            running = False
        if not running:
            return None, "Pushover plugin not running"
        return plug, ""

    def _alert_send_pushover(self, text, rule=None):
        """`rule` (the firing record) may carry its rule's priority (-1 quiet,
        1 high; 3.78.0) and sound. Priorities go to the Pushover plugin as
        text, as it expects."""
        user = self._alert_pushover_user()
        if not user:
            return False, "no Pushover user key (PUSHOVER_USER_TOKEN)"
        plug, why = self._alert_pushover_plugin()
        if plug is None:
            return False, why
        rule = rule or {}
        priority = rule.get("priority") if rule.get("priority") in ALERT_PRIORITIES else 0
        sound = rule.get("sound") if rule.get("sound") in ALERT_SOUNDS else ALERT_SOUND_DEFAULT
        props = {
            "msgTitle":    self._alert_title(),
            "msgUser":     user,
            "msgBody":     text,
            "msgSound":    sound,
            "msgPriority": str(priority),
        }
        camera = rule.get("pushCamera")
        if camera:
            base, _src = self._alert_link_base()
            if base:
                props["msgSupLinkUrl"] = f"{base}/public/dashboards/cameras.html?camera={camera}"
                name = next((c.get("name") for c in getattr(self, "cameras", ())
                             if c.get("host") == camera), None)
                props["msgSupLinkTitle"] = f"Open live {name} camera" if name else "Open live camera"
        elif rule.get("link"):
            props["msgSupLinkUrl"] = rule["link"]
            props["msgSupLinkTitle"] = ALERT_LINK_TITLE
        try:
            if camera:
                return True, self._send_camera_push(plug, props, camera)
            else:
                plug.executeAction("send", props=props)
        except Exception as exc:
            # The user key must never reach the log, even inside an exception.
            detail = str(exc).replace(user, "…") if user else str(exc)
            return False, f"Pushover plugin refused the message: {detail[:160]}"
        return True, "sent"

    def _send_camera_push(self, plug, props, camera):
        """The Pushover plugin reads a local file during its synchronous send.
        Keep it private, and never attach a stale picture if the stream fails."""
        why = "it is no longer one of the dashboards' cameras"
        try:
            if any(c.get("host") == camera for c in self.cameras):
                ok, data = self._fetch_one_snapshot(camera, timeout=3.0)
                if (ok and isinstance(data, bytes) and len(data) <= 2621440
                        and data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9")):
                    with tempfile.NamedTemporaryFile(suffix=".jpg") as image:
                        image.write(data)
                        image.flush()
                        props["msgAttachment"] = image.name
                        plug.executeAction("send", props=props, waitUntilDone=True)
                    self.logger.info(f"[Alerts] live camera push sent with a fresh JPEG ({len(data)} bytes)")
                    return "sent with a fresh snapshot and live link" if props.get("msgSupLinkUrl") else "sent with a fresh snapshot"
                why = "the picture was damaged or too large" if ok else str(data)
        except Exception as exc:
            # A send that raised might already have reached Pushover.
            if "msgAttachment" in props:
                raise
            why = f"{type(exc).__name__}: {exc}"
        self._alert_no_picture(camera, why)
        plug.executeAction("send", props=props, waitUntilDone=True)
        return "sent without a snapshot"

    def _alert_no_picture(self, camera, why):
        """Say why an alert goes without its picture: a WARNING once per camera
        per ALERT_WARN_GAP_S, so a camera that is down cannot fill the log."""
        st = self._alerts()
        now = time.time()
        key = ("picture", camera)
        with st["lock"]:
            last = st["warned"].get(key)
            loud = last is None or now - last >= ALERT_WARN_GAP_S
            if loud:
                st["warned"][key] = now
        name = next((c.get("name") for c in getattr(self, "cameras", ())
                     if c.get("host") == camera), None) or "a camera"
        text = f"[Alerts] no picture from {name} for a Pushover alert, sending it without: {why[:160]}"
        if loud:
            log(text + " (said once per half hour)", level="WARNING")
        else:
            self.logger.debug(text)

    def _alert_default_email(self):
        """(address, source): the Alerts page's default, else IndigoSecrets
        DASHBOARDS_ALERT_EMAIL, else ("", "none")."""
        saved = str((getattr(self, "cfg_store", None) or {}).get("alertEmail") or "").strip()
        if saved:
            return saved, "settings"
        sec = str(getattr(self, "alert_email_secret", "") or "").strip()
        if sec and plausible_email(sec):
            return sec, "secrets"
        return "", "none"

    def _alert_send_email(self, text, email="", rule=None):
        to = (email or "").strip() or self._alert_default_email()[0]
        if not to:
            return False, "no email address (set one on the Alerts page)"
        title = self._alert_title()
        when = datetime.now().strftime("%H:%M:%S on %d-%b-%Y")
        lines = [text, "", f"At {when}."]
        if rule and rule.get("link"):
            lines += ["", f"{ALERT_LINK_TITLE}: {rule['link']}"]
        if rule and rule.get("id") is not None:      # a test has no rule to name
            lines.append(f"Rule: {rule.get('name')} ({rule.get('kind')} {rule.get('id')}, "
                         f"{rule.get('cond')}).")
        lines += ["", "Sent by the Dashboards plugin. The rules are on the dashboards' "
                      "Alerts page."]
        # A high-priority rule (3.78.0) says so at the front of the subject,
        # where a mail list shows it.
        urgent = "Urgent: " if rule and rule.get("priority") == 1 else ""
        try:
            indigo.server.sendEmailTo(to, subject=f"{urgent}{title}: {text}"[:200],
                                      body="\n".join(lines))
        except Exception as exc:
            return False, f"Indigo could not send the email: {str(exc)[:160]}"
        return True, "sent"

    def _alert_note_result(self, channel, ok, reason, test=False):
        """A failed channel is a WARNING, once per channel and reason per
        ALERT_WARN_GAP_S, so a Pushover plugin left stopped cannot fill the
        log. The first success after a failure says so once."""
        st = self._alerts()
        label = {"pushover": "Pushover", "email": "Email"}.get(channel, channel)
        now = time.time()
        if ok:
            with st["lock"]:
                was_failing = channel in st["failing"]
                st["failing"].discard(channel)
                if was_failing:
                    st["warned"] = {k: v for k, v in st["warned"].items() if k[0] != channel}
            if was_failing:
                log(f"[Alerts] {label} alerts are being delivered again")
            return
        key = (channel, reason)
        with st["lock"]:
            st["failing"].add(channel)
            last = st["warned"].get(key)
            loud = last is None or now - last >= ALERT_WARN_GAP_S
            if loud:
                st["warned"][key] = now
        if loud:
            log(f"[Alerts] {label} alert not delivered: {reason}"
                + ("" if test else " (said once per half hour; the other channels are unaffected)"),
                level="WARNING")
        else:
            self.logger.debug(f"[Alerts] {label} alert not delivered: {reason}")

    def _alert_log_test(self, results):
        parts = []
        for ch, res in results.items():
            label = {"pushover": "Pushover", "email": "email", "browser": "browser"}.get(ch, ch)
            parts.append(f"{label} {'sent' if res['ok'] else 'failed (' + res['reason'] + ')'}")
        log(f"[Alerts] test alert: {'; '.join(parts) if parts else 'no channel to send it on'}")

    # --------------------------------------------------------
    # What can be used, and the defaults
    # --------------------------------------------------------
    def _alert_channel_status(self):
        """{"pushover": {ready, status}, "email": {ready, status, source}}. Reads
        the Pushover plugin's state, which is a quick local call."""
        if not self._alert_pushover_user():
            push = {"ready": False, "status": "no user key"}
        else:
            plug, why = self._alert_pushover_plugin()
            push = ({"ready": True, "status": "ready"} if plug is not None
                    else {"ready": False, "status": why.replace("Pushover ", "")})
        addr, src = self._alert_default_email()
        mail = ({"ready": True, "status": "ready", "source": src} if addr
                else {"ready": False, "status": "no address", "source": "none"})
        return {"pushover": push, "email": mail}

    def _alert_default_channels(self, status=None):
        """A new rule's channels: Pushover if it is set up, else email if there
        is an address, plus the browser."""
        s = status or self._alert_channel_status()
        if s["pushover"]["ready"]:
            return ["pushover", "browser"]
        if s["email"]["ready"]:
            return ["email", "browser"]
        return ["browser"]

    def _alert_firings_view(self, since=0):
        st = self._alerts()
        with st["lock"]:
            rows = [dict(f, delivered=list(f["delivered"]), failed=[dict(x) for x in f["failed"]],
                         channels=list(f["channels"]))
                    for f in st["firings"] if f["seq"] > since]
            seq = st["seq"]
        return rows, seq

    def _alert_device_name(self, dev_id):
        """The device's name in Indigo now, or None when it cannot be read."""
        try:
            return indigo.devices[dev_id].name
        except Exception:
            return None

    def _alert_target(self, rule):
        """(state, now_text, current_name) for a rule's device or variable:
        state is "ok", "disabled" or "missing"."""
        try:
            limit_rule = rule.get("cond") in ALERT_LIMIT_CONDS
            if rule.get("kind") == "device":
                dev = indigo.devices[rule.get("id")]
                if not getattr(dev, "enabled", True):
                    return "disabled", "disabled", dev.name
                if limit_rule:
                    return "ok", self._alert_limit_now(rule, dev), dev.name
                # A device with no on/off state can never meet a turns on /
                # turns off rule (review 16-12-2026): say so, not "OFF".
                if rule.get("cond") in ("on", "off") \
                        and getattr(dev, "onState", None) is None:
                    return "ok", "has no on/off state", dev.name
                # A device in error holds its last value, not a present one
                # (review 26-11-2026): say so beside it.
                if str(getattr(dev, "errorState", "") or "").strip():
                    return "ok", f"not answering, last {device_text(device_now(dev))}", dev.name
                return "ok", device_text(device_now(dev)), dev.name
            var = indigo.variables[rule.get("id")]
            if limit_rule:
                return "ok", self._alert_limit_now(rule, var), var.name
            return "ok", js_str(var.value), var.name
        except Exception:
            return "missing", "deleted in Indigo", ""

    @staticmethod
    def _alert_limit_now(rule, target):
        """What an above / below rule compares right now, in words: the
        number, or why there is none (3.78.0). Never a bare blank: a rule
        that can never fire must say so on the page."""
        if rule.get("kind") == "device":
            raw = _states_get(_field(target, "states"), rule.get("state"))
            if raw is _UNDEFINED:
                return f"has no reading called {rule.get('state')}"
        else:
            raw = _field(target, "value")
        value = number_of(raw)
        if value is None:
            return f"{js_str(raw)[:30]!r} is not a number"
        text = number_words(value)
        if rule.get("kind") == "device" and str(getattr(target, "errorState", "") or "").strip():
            return f"not answering, last {text}"
        return text

    # --------------------------------------------------------
    # Firings that survive a restart
    # --------------------------------------------------------
    def _alert_firings_path(self):
        base = indigo.server.getInstallFolderPath()
        d = os.path.join(base, "Preferences", "Plugins", self.pluginId)
        os.makedirs(d, exist_ok=True)
        return os.path.join(d, "alert_firings.json")

    def _save_alert_firings(self):
        """Write the recent firings beside the settings store (0600, atomic).
        Worker thread only. A failure is logged once and the list stays in
        memory."""
        st = self._alerts()
        with st["lock"]:
            data = {"seq": st["seq"], "firings": [dict(f) for f in st["firings"]]}
        try:
            path = self._alert_firings_path()
            text = json.dumps(data, allow_nan=False)
            tmp = f"{path}.tmp.{threading.get_ident()}"
            try:
                fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as fh:
                    fh.write(text)
                os.replace(tmp, path)
            except BaseException:
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                raise
        except Exception as exc:
            if not self.__dict__.get("_alert_save_logged"):
                self.__dict__["_alert_save_logged"] = True
                log(f"[Alerts] could not save the recent alerts list ({exc}); it is kept "
                    f"in memory until the plugin restarts", level="WARNING")

    def _alert_state_path(self):
        return os.path.join(os.path.dirname(self._alert_firings_path()), "alert_state.json")

    def _save_alert_state(self):
        """Write the level rules' records (3.78.0) beside the firings (0600,
        atomic). Worker thread only; a failure is logged once."""
        st = self._alerts()
        with st["lock"]:
            data = {"v": 1, "level": {k: dict(e) for k, e in st["level"].items()}}
            for k, since in (st.get("unsent") or {}).items():
                e = data["level"].get(k) or {}
                if e.get("on") and e.get("done") and e.get("since") == since:   # that one, not a later one
                    e["owed"] = True
        try:
            path = self._alert_state_path()
            text = json.dumps(data, allow_nan=False)
            tmp = f"{path}.tmp.{threading.get_ident()}"
            try:
                fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as fh:
                    fh.write(text)
                os.replace(tmp, path)
            except BaseException:
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                raise
        except Exception as exc:
            if not self.__dict__.get("_alert_state_logged"):
                self.__dict__["_alert_state_logged"] = True
                log(f"[Alerts] could not save what the number and timed rules have seen ({exc}); "
                    f"after a restart they start again from what they read then", level="WARNING")

    def _load_alert_state(self):
        """Read the level rules' records back at startup, before the rules are
        indexed (which drops the records of rules that have gone). A record
        that is malformed is dropped by itself; a file that cannot be read
        starts empty. Returns how many records were kept."""
        st = self._alerts()
        try:
            path = self._alert_state_path()
            if not os.path.isfile(path):
                return 0
            with open(path, encoding="utf-8") as fh:
                data = json.load(fh)
        except Exception as exc:
            log(f"[Alerts] the saved state of the number and timed rules could not be read "
                f"({exc}); they start again from what they read now", level="WARNING")
            return 0
        kept = {}
        raw = data.get("level") if isinstance(data, dict) else None
        for key, e in (raw.items() if isinstance(raw, dict) else []):
            if not isinstance(key, str) or not isinstance(e, dict) or not isinstance(e.get("on"), bool):
                continue
            if not e["on"]:
                kept[key] = {"on": False}
                continue
            since = e.get("since")
            if isinstance(since, bool) or not isinstance(since, (int, float)) \
                    or not math.isfinite(since):
                continue
            kept[key] = {"on": True, "since": float(since), "done": e.get("done") is True,
                         "owed": e.get("owed") is True}
            # 16-12-2026: first seen already true, and the cooldown's send time
            if e.get("quiet") is True:
                kept[key]["quiet"] = True
            until = e.get("until")
            if not isinstance(until, bool) and isinstance(until, (int, float)) \
                    and math.isfinite(until):
                kept[key]["until"] = float(until)
        with st["lock"]:
            st["level"] = kept
        return len(kept)

    def _load_alert_firings(self):
        """Read the list back at startup. Anything malformed is dropped; a
        firing still being sent when the plugin stopped is marked as not sent."""
        st = self._alerts()
        try:
            path = self._alert_firings_path()
            if not os.path.isfile(path):
                return 0
            with open(path, encoding="utf-8") as fh:
                data = json.load(fh)
        except Exception as exc:
            log(f"[Alerts] the saved recent alerts could not be read ({exc}); starting "
                f"with an empty list", level="WARNING")
            return 0
        rows = []
        for f in (data.get("firings") if isinstance(data, dict) else None) or []:
            if not isinstance(f, dict) or not isinstance(f.get("seq"), int) \
                    or not isinstance(f.get("t"), (int, float)) or not isinstance(f.get("text"), str):
                continue
            f = dict(f)
            f["channels"] = [c for c in (f.get("channels") or []) if c in ALERT_CHANNELS]
            f["delivered"] = [c for c in (f.get("delivered") or []) if c in ALERT_CHANNELS]
            f["failed"] = [x for x in (f.get("failed") or []) if isinstance(x, dict)]
            if f.get("pending"):
                f["failed"] += [{"channel": c, "reason": "the plugin stopped before it was sent"}
                                for c in f["channels"] if c != "browser"
                                and c not in f["delivered"]]
            f["pending"] = False
            rows.append(f)
        rows.sort(key=lambda f: f["seq"], reverse=True)
        with st["lock"]:
            st["firings"].clear()
            st["firings"].extend(rows[:ALERT_FIRINGS_MAX])
            saved_seq = data.get("seq") if isinstance(data.get("seq"), int) else 0
            st["seq"] = max([st["seq"], saved_seq] + [f["seq"] for f in rows])
        return len(rows)

    # --------------------------------------------------------
    # Endpoints
    # --------------------------------------------------------
    def handleAlertRules(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/alertRules/
        Body {} for everything the Alerts page shows, or {"firingsSince": seq}
        for only the firings after seq (what every open page polls)."""
        payload, _reply = self._request_body(action)
        if _reply:
            return _reply
        try:
            since = payload.get("firingsSince")
            if since is not None:
                if isinstance(since, bool) or not isinstance(since, (int, float)):
                    return self._evo_reply({"ok": False, "error": "firingsSince must be a number"},
                                           status=400)
                rows, seq = self._alert_firings_view(since)
                browser = sum(1 for r in self._alert_rules()
                              if "browser" in (r.get("channels") or []) and r.get("enabled", True))
                return self._evo_reply({"ok": True, "seq": seq, "firings": rows,
                                        "active": self._alerts_active(),
                                        "browserRules": browser if self._alerts_active() else 0,
                                        "browserWindow": ALERT_BROWSER_WINDOW_S,
                                        "now": time.time()})
            return self._evo_reply(self._alert_full_view())
        except Exception as exc:
            self.logger.error(f"[Alerts] alertRules failed: {type(exc).__name__}: {exc}")
            return self._evo_reply({"ok": False, "error": str(exc)}, status=500)

    def _alert_full_view(self):
        status = self._alert_channel_status()
        st = self._alerts()
        with st["lock"]:
            episodes = {k: dict(e) for k, e in st["level"].items()}
        rules = []
        for r in self._alert_rules():
            state, now_text, current = self._alert_target(r)
            row = dict(r, target=state, now=now_text, targetName=current)
            # 3.78.0: what a level rule has seen, so the page can say "true
            # since 9:40pm, sends at 9:50pm" or "kept back until its hours".
            ep = episodes.get(rule_key(r)) if is_level_rule(r) else None
            if ep is not None:
                row["episode"] = ep
            rules.append(row)
        addr, src = self._alert_default_email()
        store = getattr(self, "cfg_store", None) or {}
        rows, seq = self._alert_firings_view(0)
        return {
            "ok": True,
            "rules": rules,
            "active": self._alerts_active(),
            "rev": _rules_rev(store),
            "max": ALERT_RULES_MAX,
            "defaultEmail": str(store.get("alertEmail") or ""),
            # 2.1: where recording links open, and what they use while unset
            "linkBase": str(store.get("alertLinkBase") or ""),
            "linkBaseNow": self._alert_link_base()[0],
            "pushCameras": [{"host": c["host"], "name": c.get("name") or c["host"]}
                            for c in getattr(self, "cameras", ()) if c.get("host")],
            "recordings": bool(getattr(self, "_ss_enabled", lambda: False)()),
            # The IndigoSecrets fallback is named, not shown.
            "emailSource": src,
            "channels": status,
            "defaultChannels": self._alert_default_channels(status),
            "firings": rows,
            "seq": seq,
            "browserWindow": ALERT_BROWSER_WINDOW_S,
            "now": time.time(),
            # 3.78.0: the choices the Add form offers, from the one list the
            # save is checked against.
            "sounds": list(ALERT_SOUNDS),
            "holdMax": ALERT_HOLD_MAX_MIN,
            "limitMax": ALERT_LIMIT_MAX,
        }

    def handleSaveAlertRules(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/saveAlertRules/
        Body {"rules": [...], "active": bool, "defaultEmail": str, "rev": n,
        "migrate": bool}. Replaces the whole list. `rev` (the one alertRules
        handed out) refuses a save made from an out-of-date page; `migrate`
        refuses to move a browser's rules over rules the plugin already has."""
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply
        return self._alert_save(payload)

    def _alert_save(self, payload):
        store = dict(getattr(self, "cfg_store", None) or {})
        have = self._alert_rules()
        rev = _rules_rev(store)
        want_rev = payload.get("rev")
        if want_rev is not None and (isinstance(want_rev, bool) or want_rev != rev):
            return self._evo_reply({"ok": False, "reason": "stale", "rev": rev,
                                    "error": "the rules were changed somewhere else; "
                                             "this page has been brought up to date"}, status=409)
        if payload.get("migrate") is True and have:
            return self._evo_reply({"ok": False, "reason": "not_empty",
                                    "error": f"the plugin already has {len(have)} rule"
                                             f"{'' if len(have) == 1 else 's'}, so nothing was "
                                             f"moved from this browser"}, status=409)
        errors = []
        new_email = store.get("alertEmail") or ""
        if "defaultEmail" in payload:
            de = payload.get("defaultEmail")
            if de is None or (isinstance(de, str) and not de.strip()):
                new_email = ""
            elif not plausible_email(de.strip() if isinstance(de, str) else de):
                errors.append(f"{str(de)[:60]!r} does not look like an email address")
            else:
                new_email = de.strip()
        new_link = store.get("alertLinkBase") or ""
        if "linkBase" in payload:
            lb = payload.get("linkBase")
            if lb is None or (isinstance(lb, str) and not lb.strip()):
                new_link = ""
            elif clean_link_base(lb) is None:
                errors.append(f"{str(lb)[:60]!r} is not an address such as https://house.example:8176")
            else:
                new_link = clean_link_base(lb)
        active = payload.get("active", self._alerts_active())
        if not isinstance(active, bool):
            errors.append("active must be true or false")
        if "rules" in payload:
            status = self._alert_channel_status()
            clean, rule_errors = validate_rules(payload.get("rules"),
                                                self._alert_default_channels(status))
            errors += rule_errors
            if not rule_errors:
                clean = settle_own(clean, have, self._alert_device_name)
                hosts = {c.get("host") for c in getattr(self, "cameras", ())}
                existing = {(rule_key(r), r.get("pushCamera")) for r in have}
                if any(r.get("pushCamera") and r["pushCamera"] not in hosts
                       and (rule_key(r), r["pushCamera"]) not in existing for r in clean):
                    errors.append("Choose a camera already set up in Dashboards.")
        else:
            clean = have
        if errors:
            return self._evo_reply({"ok": False, "error": "; ".join(errors[:6])
                                    + (f" (and {len(errors) - 6} more)" if len(errors) > 6 else "")},
                                   status=400)
        store.update({"alertRules": clean, "alertsActive": active, "alertEmail": new_email,
                      "alertLinkBase": new_link,
                      "alertRulesRev": rev + 1})
        try:
            self.cfg_store = self._save_config_store(store)
        except Exception as exc:
            self.logger.error(f"[Alerts] could not save the alert rules: {exc}")
            return self._evo_reply({"ok": False, "error": f"the rules could not be saved: {exc}"},
                                   status=500)
        self._alert_reindex()
        if payload.get("migrate") is True:
            log(f"[Alerts] {len(clean)} alert rule{'' if len(clean) == 1 else 's'} moved from a "
                f"browser into the plugin; they now fire with no dashboard page open")
        else:
            self.logger.debug(f"[Alerts] rules saved: {len(clean)}, active={active}")
        reply = self._alert_full_view()
        return self._evo_reply(reply)

    def handleSendTestAlert(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/sendTestAlert/
        Body {"channels": [...], "nonce": "<8-64 chars>", "email"?: str, "pushCamera"?: host}. Sends
        "Test from Dashboards" off the dispatch path and answers with each
        channel's result, or 503 {pending} while it is still sending: the page
        asks again with the same nonce and collects the answer."""
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply
        nonce = payload.get("nonce")
        if not isinstance(nonce, str) or not _NONCE_RE.match(nonce):
            return self._evo_reply({"ok": False, "error": "nonce must be 8-64 letters, digits, - or _"},
                                   status=400)
        chans = payload.get("channels")
        if not isinstance(chans, list) or not chans or any(c not in ALERT_CHANNELS for c in chans):
            return self._evo_reply({"ok": False, "error": "channels must list one or more of "
                                    + ", ".join(ALERT_CHANNELS)}, status=400)
        chans = [c for c in ALERT_CHANNELS if c in chans]
        email = payload.get("email") or ""
        if email and not plausible_email(email.strip() if isinstance(email, str) else email):
            return self._evo_reply({"ok": False, "error": "that does not look like an email address"},
                                   status=400)
        email = email.strip() if isinstance(email, str) else ""

        camera = payload.get("pushCamera")
        if camera and ("pushover" not in chans or not isinstance(camera, str)
                       or not any(c.get("host") == camera for c in getattr(self, "cameras", ()))):
            return self._evo_reply({"ok": False, "error": "Choose a configured camera for Pushover."},
                                   status=400)

        def produce():
            rule = {"pushCamera": camera} if camera else None
            results = self._alert_deliver(chans, ALERT_TEST_TEXT, email=email, rule=rule, test=True)
            self._alert_log_test(results)
            return results

        state, results = self._offpath_get(f"alert-test:{nonce}", produce, ALERT_TEST_TTL_S,
                                           wait=self.OFFPATH_WAIT, lane="alerts")
        if state == "fresh":
            return self._evo_reply({"ok": True, "results": results, "text": ALERT_TEST_TEXT})
        if state == "failed":
            return self._evo_reply({"ok": False, "error": results}, status=500)
        return self._evo_reply({"ok": False, "pending": True,
                                "error": "still sending the test alert"}, status=503)

    def menuSendTestAlert(self, valuesDict=None, typeId=None):
        """Menu: send "Test from Dashboards" over every channel that is set up,
        on the alert worker, which logs the result."""
        status = self._alert_channel_status()
        chans = [c for c in ("pushover", "email") if status[c]["ready"]]
        if not chans:
            log("[Alerts] no alert channel is set up: Pushover says "
                f"\"{status['pushover']['status']}\" and email has no address. Set "
                "PUSHOVER_USER_TOKEN (IndigoSecrets or Configure), or an email address on the "
                "Alerts page", level="WARNING")
            return True
        log(f"[Alerts] sending a test alert by {' and '.join(chans)}…")
        self._alert_enqueue(self._alerts(), ("test", chans))
        return True
