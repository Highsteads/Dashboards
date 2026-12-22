#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    Appliance_Scheduler.py
# Description: Says when to run each metered appliance so it costs the least grid import,
#              using the solar forecast, the house's own load profile and the battery.
# Author:      CliveS & Claude Opus 5; Claude Opus 5.5 (2.3); Claude Opus 5.6 (2.4)
# Date:        22-12-2026 18:33
# Version:     2.4
# v2.4 (22-12-2026, review of all the scripts) - plans for appliances only, not for fridge
#      monitors, and says what it does not know instead of guessing: a plugin that has stopped,
#      a forecast over 12 hours old, a history it could not read. A deadline it can no longer
#      meet is the next day's, and a machine no longer watched loses its last advice. A fault
#      that lasts is said once, and a crash is left to Script Ticker to report. --push is gone.
#      Needs appliance_planner.py 1.1.
# v2.3 (07-12-2026, four-plugin review F96, F95) - a standing fault is said once, not on
#      every 15-minute run: an unreadable forecast or site file, a rates variable that is not
#      JSON, an unreadable battery and a deadline that is not a time each WARN once (through
#      TICK_MEMORY, which Script Ticker and Dashboards keep between runs) and are said again
#      only if the fault changes or comes back after a good read. Run by hand, each run says
#      it once as before. The header's note on cached modules is corrected (F95).
# v2.2 (07-12-2026, ShellyDirect review follow-up) - SCRIPT_VERSION agrees with this header
#      (it still read 1.0).
# v2.1 (07-12-2026, ShellyDirect deep review) - a NEW <key>_advice variable is created in the
#      variable folder called "Server Room", found by name at run time, instead of at the top
#      level. If no folder has that name it is created at the top level as before, and the log
#      says so. Advice variables that already exist are not moved.
# v2.0 (09-09-2026) - EVERY ApplianceMonitor device, not just the washing machine, and each
#      one's cycle profile MEASURED FROM ITS OWN HISTORY rather than typed in here.
#      Asked for a tumble dryer and a dishwasher; neither is metered (confirmed by CliveS,
#      and by a sweep of all 35 power-reporting devices plus the whole IoT subnet - the one
#      unaccounted Shelly is a UNI with no meters at all). Rather than invent cycle figures
#      for two machines nobody can measure, which is exactly what this page refuses to do,
#      the scheduler now discovers whatever IS metered. Plug a metering Shelly into the
#      dryer, add an ApplianceMonitor device pointed at it, and it appears here with real
#      figures once it has run five cycles. No code change.
#
# The thinking lives in appliance_planner.py, which is pure. What it does not know about the
# tariff the house is on is in its header.
# NB the engine is deliberately NOT called appliance_scheduler.py: this volume is
# case-insensitive, so that name and this one would be the SAME FILE, and installing the
# pair silently leaves one copy of the runner where the engine should be.
# This file only fetches live values, calls it, and says the answer out loud.
#
# It does NOT switch anything on. The washing machine's Shelly is monitor-only by three
# separate mechanisms and that is deliberate, and a washing machine has to be loaded by a
# person anyway - so a person is standing in front of it exactly when the advice is useful.
#
# DEADLINE: put "HH:MM" in the Indigo variable `washing_machine_deadline` to say when the
# wash must be finished by. Blank or missing means 22:00. Once a wash started now would not
# be finished in time, it means the same time a day later.
#
# CACHED MODULES. A module is imported once per host lifetime, and production now runs in
# long-lived hosts, not fresh interpreters: Script Ticker every 15 minutes, Dashboards when
# Script Ticker is stopped (v2.3 corrects the old note, which said production ran from
# Indigo triggers and schedules). Script Ticker 1.9.0 and later drops the modules a run
# imported from this folder after each run, so an edit to appliance_planner.py is read on
# the next run. Dashboards, and any ClaudeBridge or older Script Ticker host, keeps the
# copy it first loaded until that plugin restarts - with perfectly plausible output.
# Restart the plugin that runs it after editing the planner if in doubt.

import json
import logging
import os
import sys
from datetime import datetime, timedelta

try:
    from zoneinfo import ZoneInfo
except ImportError:                                   # pragma: no cover
    ZoneInfo = None

SCRIPT_VERSION = "2.4"                                # keep in step with # Version: above

# Indigo execs a companion script without setting __file__, so this cannot simply ask where
# it lives - the same guard every companion script here carries.
_SCRIPTS = os.path.dirname(os.path.abspath(__file__)) \
    if "__file__" in globals() else \
    "/Library/Application Support/Perceptive Automation/Python Scripts"
# Guard the insert: the Dashboards tick execs this in its own host every few minutes, and an
# unguarded insert grew sys.path by one entry a tick until the companion scripts learned not to.
if _SCRIPTS not in sys.path:
    sys.path.insert(0, _SCRIPTS)
import appliance_planner as sched                     # noqa: E402

FORECAST_PATH = os.path.join(_SCRIPTS, "openmeteo_forecast.json")
SITE_PATH     = os.path.join(_SCRIPTS, "sigen_site_config.json")
PLAN_PATH     = os.path.join(_SCRIPTS, "appliance_plan.json")

APPLIANCE_PLUGIN  = "com.clives.indigoplugin.appliancemonitor"
APPLIANCE_TYPE    = "applianceMonitor"          # its other type watches fridges, which have no cycles
INVERTER_NAME     = "Sigenergy Inverter"
PROFILE_CACHE     = os.path.join(_SCRIPTS, "appliance_profiles.json")
PROFILE_MAX_AGE_H = 24.0              # the medians barely move; the history read is not free

HISTORY_DB = None                     # resolved at run time from the Indigo install folder
HISTORY_LOOKBACK_ROWS = 30000         # PK range, never a ts filter - the ts column is unindexed

ADVICE_FOLDER_NAME = "Server Room"    # where a NEW advice variable is filed; found by name

RATES_TODAY    = "elec_rates_today_json"
RATES_TOMORROW = "elec_rates_tomorrow_json"

DEFAULT_DEADLINE_HOUR = 22
FORECAST_MAX_AGE_H    = 12.0          # as Morning_Brief.py; the plugin renews it all day

_LOG_LEVELS = {"DEBUG": logging.DEBUG, "INFO": logging.INFO, "WARNING": logging.WARNING,
               "ERROR": logging.ERROR, "CRITICAL": logging.CRITICAL}


def _lvl(level):
    if isinstance(level, int):
        return level
    return _LOG_LEVELS.get(str(level).upper(), logging.INFO)


def log(message, level="INFO"):
    stamp = datetime.now().strftime("%H:%M:%S.%f")[:-3]
    try:
        indigo.server.log(f"[{stamp}] {message}", level=_lvl(level))
    except NameError:
        print(f"[{stamp}] {level:<7} {message}")


# v2.3: TICK_MEMORY outlives a run under Script Ticker and Dashboards; a hand run gets a
# fresh dict, so it says each fault once.
_MEM = globals().get("TICK_MEMORY")
if not isinstance(_MEM, dict):
    _MEM = {}


def warn_once(key, message):
    """WARN when the message for `key` changes, not on every run (F96)."""
    if _MEM.get(f"laundry-once:{key}") == message:
        return
    _MEM[f"laundry-once:{key}"] = message
    log(message, "WARNING")


def clear_once(key):
    """A good read: the next fault of this kind is said again."""
    _MEM.pop(f"laundry-once:{key}", None)


# ---------------------------------------------------------------------------
# Live values. Each returns None rather than a plausible-looking default.
# ---------------------------------------------------------------------------

def read_json(path):
    key = f"read:{os.path.basename(path)}"
    try:
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, ValueError) as err:
        warn_once(key, f"could not read {os.path.basename(path)}: {err}")
        return None
    clear_once(key)
    return data


def variable(name, default=""):
    try:
        return indigo.variables[name].value
    except Exception:                                  # noqa: BLE001 - absent is normal
        return default


def parse_iso(text):
    text = str(text).strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    return datetime.fromisoformat(text)


def rate_spans():
    """Both shapes at once: Tracker publishes one long span, Agile publishes half hours,
    and a day routinely arrives with 46 of its 48 slots. Nothing here counts entries.

    Octopus gives no end for a price that has none, so it stands until the next one starts,
    or to the end of tomorrow."""
    spans = []
    for name in (RATES_TODAY, RATES_TOMORROW):
        raw = variable(name, "")
        if not raw:
            continue
        try:
            rows = json.loads(raw)
        except ValueError:
            warn_once(f"json:{name}", f"{name} is not valid JSON")
            continue
        if not isinstance(rows, list):
            warn_once(f"json:{name}", f"{name} is not a list of prices")
            continue
        clear_once(f"json:{name}")
        unread = 0
        for row in rows:
            try:
                spans.append({"start": parse_iso(row["valid_from"]),
                              "end":   parse_iso(row["valid_to"]) if row.get("valid_to") else None,
                              "pence": float(row["value_inc_vat"])})
            except (AttributeError, KeyError, TypeError, ValueError):
                unread += 1
        if unread:
            warn_once(f"rows:{name}", f"{unread} of the {len(rows)} prices in {name} could not be "
                                      f"read, so they are left out")
        else:
            clear_once(f"rows:{name}")
    midnight = datetime.now(sched.site_tz()).replace(hour=0, minute=0, second=0, microsecond=0)
    for span in spans:
        if span["end"] is None:
            span["end"] = min((s["start"] for s in spans if s["start"] > span["start"]),
                              default=midnight + timedelta(days=2))
    return spans


def solar_forecast(now):
    """The forecast hour by hour, or {} when it is missing or was made over 12 hours ago: one
    that has stopped being renewed says nothing about today."""
    forecast = read_json(FORECAST_PATH)
    if forecast is None:
        return {}
    try:
        made = parse_iso(forecast["generated_at"])
    except (KeyError, TypeError, ValueError):
        warn_once("forecast", "the solar forecast does not say when it was made, so it is not used")
        return {}
    if not -0.1 <= (now.timestamp() - made.timestamp()) / 3600.0 <= FORECAST_MAX_AGE_H:
        dated = made.astimezone(now.tzinfo).strftime("%H:%M on %d-%m-%Y")
        warn_once("forecast", f"the solar forecast is dated {dated}, not within the last "
                              f"{FORECAST_MAX_AGE_H:.0f} hours, so it is not used")
        return {}
    clear_once("forecast")
    return forecast.get("hourly") or {}


def plugin_running(plugin_id):
    """True while the plugin is installed, enabled and running. A stopped plugin leaves the
    last readings of its devices in place, looking like new ones."""
    try:
        plugin = indigo.server.getPlugin(plugin_id)
        return bool(plugin.isInstalled() and plugin.isEnabled() and plugin.isRunning())
    except Exception:                                  # noqa: BLE001
        return False


def live_battery(site):
    """Current pack state. Capacity and reserve come from the plugin's own site config, so
    a fifth battery module cannot silently leave a hardcoded 35.04 behind."""
    try:
        inv = indigo.devices[INVERTER_NAME]
        if not inv.enabled:
            raise ValueError(f"{INVERTER_NAME} is switched off in Indigo")
        if not plugin_running(inv.pluginId):
            raise ValueError(f"the plugin behind {INVERTER_NAME} is not running")
        soc = float(inv.states["batterySoc"])
    except Exception as err:                           # noqa: BLE001
        warn_once("battery", f"could not read the battery: {err}")
        return None
    clear_once("battery")
    b = site.get("battery", {})
    r = site.get("resilience", {})
    month = datetime.now().month
    reserve = r.get("winter_pct" if month in (11, 12, 1, 2, 3) else "summer_pct", 15.0)
    return sched.Battery(soc, b.get("capacity_kwh", 35.04), float(reserve),
                         b.get("efficiency", 0.94))


def deadline_set(key):
    """(hour, minute) as somebody set it in `<key>_deadline`, which holds "HH:MM", or None if
    that is blank or not a time.

    The variable is named from the key so the washing machine keeps the one it already has,
    and a dryer added later gets tumble_dryer_deadline without anybody wiring it up.
    """
    name = f"{key}_deadline"
    raw, wanted = variable(name, "").strip(), None
    try:
        if raw:
            hh, mm = (int(x) for x in raw.split(":", 1))
            if not (0 <= hh <= 23 and 0 <= mm <= 59):
                raise ValueError(raw)
            wanted = hh, mm
        clear_once(f"deadline:{name}")
    except (ValueError, TypeError):
        warn_once(f"deadline:{name}", f"{name} is {raw!r}, which is not a time like "
                                      f"16:00 - using the default instead")
    return wanted


def deadline_for(key, now, minutes=0):
    """When this appliance must be finished by: the next time its deadline comes round. Given
    `minutes`, how long it takes, the first one that a run started now would be done by."""
    hh, mm = deadline_set(key) or (DEFAULT_DEADLINE_HOUR, 0)
    wanted = now.replace(hour=hh, minute=mm, second=0, microsecond=0)
    while wanted <= now or sched.later(now, minutes) > wanted:
        wanted += timedelta(days=1)
    return wanted


# ---------------------------------------------------------------------------
# Discovering what is metered, and measuring what it does
# ---------------------------------------------------------------------------

def monitor_devices():
    """Every appliance Appliance Monitor watches, enabled, as (device, key, label). If Indigo
    cannot list its devices this raises: not knowing is not the same as having none."""
    return [(dev, sched.appliance_key(dev.name), sched.appliance_label(dev.name))
            for dev in indigo.devices
            if dev.pluginId == APPLIANCE_PLUGIN and dev.deviceTypeId == APPLIANCE_TYPE
            and dev.enabled]


def history_db_path():
    global HISTORY_DB
    if HISTORY_DB is None:
        try:
            HISTORY_DB = os.path.join(indigo.server.getInstallFolderPath(),
                                      "Logs", "indigo_history.sqlite")
        except Exception:                              # noqa: BLE001
            HISTORY_DB = ""
    return HISTORY_DB


def cycles_from_history(device_id):
    """The finished cycles this monitor has recorded: (minutes, kwh, peaks), or None when the
    history could not be read, which is not the same as a machine that has never run.

    PK-RANGED, never filtered on ts. That column has no index, so a ts filter reads the whole
    table and holds a lock the SQL Logger's writes queue behind - the fault that wedged the
    server for three minutes on 15-Jul-2026.
    """
    import sqlite3
    path = history_db_path()
    fault = f"history:{device_id}"
    if not path or not os.path.exists(path):
        warn_once(fault, "could not read the cycle history: there is no history file")
        return None
    table = f"device_history_{int(device_id)}"
    try:
        db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
        cur = db.cursor()
        cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name=?", (table,))
        hi = None
        if cur.fetchone():
            cur.execute(f"SELECT MAX(id) FROM {table}")
            hi = (cur.fetchone() or [None])[0]
        if hi is None:
            clear_once(fault)
            return [], [], []
        low = hi - HISTORY_LOOKBACK_ROWS
        out = []
        for col in ("lastcycleminutes", "lastcycleenergykwh", "lastcyclepeakwatts"):
            try:
                cur.execute(f"SELECT {col} FROM {table} WHERE id > ? AND {col} IS NOT NULL "
                            f"ORDER BY id", (low,))
                out.append([row[0] for row in cur.fetchall()])
            except sqlite3.OperationalError as err:
                if "no such column" not in str(err):
                    raise                              # locked, say: the cycles are there
                out.append([])                         # a column this monitor never wrote
        clear_once(fault)
        return tuple(out)
    except sqlite3.Error as err:
        warn_once(fault, f"could not read the cycle history: {err}")
        return None
    finally:
        try:
            db.close()
        except Exception:                              # noqa: BLE001
            pass


def load_profile_cache():
    try:
        with open(PROFILE_CACHE, encoding="utf-8") as handle:
            return json.load(handle)
    except (OSError, ValueError):
        return {}


def save_profile_cache(cache):
    try:
        tmp = PROFILE_CACHE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as handle:
            json.dump(cache, handle, indent=2)
        os.replace(tmp, PROFILE_CACHE)
        clear_once("profiles")
    except OSError as err:
        warn_once("profiles", f"could not cache the profiles: {err}")


def profile_for(dev, key, label, cache, now_ts):
    """This appliance's measured profile, or None if it has not run enough to know.

    None is the honest answer for a machine that has run twice, and the page says so rather
    than quoting a median of two or a figure off the manual. When the history cannot be read
    the last good figures stand, and it is asked for again on the next run; with none to
    stand, NoPlan says so.
    """
    entry = cache.get(key)
    cycles = None
    if not entry or (now_ts - entry.get("at", 0)) >= PROFILE_MAX_AGE_H * 3600:
        cycles = cycles_from_history(dev.id)
        if cycles is None and not (entry or {}).get("profile"):
            raise sched.NoPlan(f"I could not read {label}'s past cycles, so I do not know how long "
                               f"it takes or what it uses.")
    if cycles is None:
        if not entry.get("profile"):
            return None
        pr = entry["profile"]
        return sched.Appliance(key, label, pr["minutes"], pr["kwh"], pr["peak_watts"],
                               measured_from=pr.get("measured_from", ""),
                               cycles_measured=pr.get("cycles", 0))
    app = sched.profile_from_cycles(key, label, *cycles)
    cache[key] = {"at": now_ts,
                  "profile": None if app is None else
                             {"minutes": app.duration_minutes, "kwh": app.energy_kwh,
                              "peak_watts": app.peak_watts, "cycles": app.cycles_measured,
                              "measured_from": app.measured_from}}
    return app


def cycle_in_progress(dev, app, now):
    """If it is running, say how it is getting on rather than when to start it."""
    state = dev.states.get("cycleState")
    if state not in ("running", "finishing"):
        return None
    started = dev.states.get("cycleStartedAt") or 0
    watts = dev.states.get("currentWatts") or 0.0
    label = (app.label if app else sched.appliance_label(dev.name)).capitalize()
    if not started:
        return f"{label} is running now."
    began = datetime.fromtimestamp(started, tz=now.tzinfo)
    if not app:
        return (f"{label} is on. It started at {sched._clock(began)} and is drawing "
                f"{watts:.0f} watts.")
    expected = sched.later(began, app.duration_minutes)
    left = int((expected.timestamp() - now.timestamp()) // 60)
    if left > 0:
        return (f"{label} is already on. It started at {sched._clock(began)} and should "
                f"finish about {sched._clock(expected)}, so about {left} minutes to go. "
                f"It is drawing {watts:.0f} watts.")
    return (f"{label} started at {sched._clock(began)} and is past its usual "
            f"{app.duration_minutes} minutes, so it should be finishing now. It is drawing "
            f"{watts:.0f} watts.")


# ---------------------------------------------------------------------------

def build_plan():
    tz = sched.site_tz()
    now = datetime.now(tz)
    monitors = monitor_devices()
    out = {"generated": now.isoformat(), "appliances": []}

    if not monitors:
        out["note"] = ("Nothing is metered yet. Put a metering plug on an appliance and add "
                       "an Appliance Monitor device pointed at it, and it will appear here.")
        return out

    site = read_json(SITE_PATH)
    solar = solar_forecast(now)
    house = ((site or {}).get("consumption") or {}).get("hourly_kwh") or {}
    battery = live_battery(site) if site else None
    rates = rate_spans()

    # One reason, said once, rather than repeated against every appliance.
    missing = None
    if not solar or not house:
        missing = ("I cannot see the solar forecast or the house's load profile, so I have no "
                   "way to work out a good time. A forecast that has not arrived is not a "
                   "forecast of no sun, so I would rather say nothing than guess.")
    elif battery is None:
        missing = "I cannot read the battery, so I cannot tell what a run would actually cost."
    elif not rates:
        missing = "I have no electricity prices to compare times with."

    watching = plugin_running(APPLIANCE_PLUGIN)
    if watching:
        clear_once("watching")
    else:
        warn_once("watching", "Appliance Monitor is not running, so what its devices say is old "
                              "and no advice is given")

    cache = load_profile_cache()
    for dev, key, label in sorted(monitors, key=lambda t: t[1]):
        entry = {"key": key, "label": label, "device_id": dev.id}
        if not watching:
            entry.update(state="no_plan", message=(
                f"I cannot see whether {label} is on, because the Appliance Monitor plugin is not "
                f"running, so I cannot say when to run it."))
            out["appliances"].append(entry)
            continue

        unread = ""
        try:
            app = profile_for(dev, key, label, cache, now.timestamp())
        except sched.NoPlan as err:
            app, unread = None, str(err)

        running = cycle_in_progress(dev, app, now)
        if running:
            entry.update(state="running", message=running)
            out["appliances"].append(entry)
            continue

        if app is None:
            entry.update(state="unmeasured", message=unread or (
                f"{label.capitalize()} has not run enough times yet for me to know how long "
                f"it takes or what it uses. Once it has finished about five cycles I can say "
                f"when to run it."))
            out["appliances"].append(entry)
            continue

        entry["appliance"] = {"label": app.label, "minutes": app.duration_minutes,
                              "kwh": app.energy_kwh, "measured_from": app.measured_from}
        if missing:
            entry.update(state="no_plan", message=missing)
            out["appliances"].append(entry)
            continue

        deadline = deadline_for(key, now, app.duration_minutes)
        first, late = deadline_for(key, now), ""
        if first < deadline and deadline_set(key):
            late = (f"It can no longer be finished by {sched._clock(first)} "
                    f"{sched._day_word(first, now)}. ")
        try:
            best, every = sched.plan(app, now, deadline, battery, solar, house, rates)
        except sched.NoPlan as err:
            entry.update(state="no_plan", message=late + str(err),
                         deadline=deadline.isoformat())
            out["appliances"].append(entry)
            continue

        entry.update(
            state="planned",
            message=late + sched.describe(app, best, every, now, deadline, rates),
            deadline=deadline.isoformat(),
            start=best.start.isoformat(), finish=best.finish.isoformat(),
            grid_kwh=round(best.grid_kwh, 3), cost_p=round(best.cost_p, 2),
            solar_kwh=round(best.solar_kwh, 3), battery_kwh=round(best.battery_kwh, 3),
            battery_soc_pct=battery.soc_pct,
            options=[{"start": s.start.isoformat(), "grid_kwh": round(s.grid_kwh, 3),
                      "cost_p": round(s.cost_p, 2)} for s in every],
        )
        out["appliances"].append(entry)

    save_profile_cache(cache)
    return out


def write_plan(plan_dict):
    """Atomically, so a dashboard can never read half a file."""
    tmp = PLAN_PATH + ".tmp"
    try:
        with open(tmp, "w", encoding="utf-8") as handle:
            json.dump(plan_dict, handle, indent=2)
        os.replace(tmp, PLAN_PATH)
        clear_once("plan")
    except OSError as err:
        warn_once("plan", f"could not write the plan: {err}")


def planned_last_time():
    """{key: label} of the appliances in the plan as the last run left it."""
    try:
        with open(PLAN_PATH, encoding="utf-8") as handle:
            return {e["key"]: e["label"] for e in json.load(handle)["appliances"]}
    except (OSError, ValueError, KeyError, TypeError):
        return {}


def advice_folder_id():
    """The id of the variable folder called ADVICE_FOLDER_NAME, or None if there is none.
    Looked up by name every time, so a folder that is renumbered or recreated is still found."""
    try:
        for folder in indigo.variables.folders:
            if folder.name == ADVICE_FOLDER_NAME:
                return folder.id
    except Exception as err:                           # noqa: BLE001
        log(f"could not read the variable folders: {err}", "WARNING")
    return None


_SAID = {}      # per run: Script Ticker gives each run fresh globals


def set_advice(key, text):
    """One variable per appliance, so a control page or a trigger can read any of them.
    A new one is filed in the Server Room folder (v2.1); one that exists stays where it is."""
    name = f"{key}_advice"
    try:
        if name in indigo.variables:
            indigo.variable.updateValue(indigo.variables[name].id, str(text))
            clear_once(f"advice:{key}")
            return
        folder_id = advice_folder_id()
        if folder_id is None:
            if not _SAID.get("no_folder"):
                _SAID["no_folder"] = True
                log(f"There is no variable folder called {ADVICE_FOLDER_NAME}, so new "
                    f"advice variables are created at the top level.", "WARNING")
            indigo.variable.create(name, str(text))
        else:
            indigo.variable.create(name, str(text), folder=folder_id)
        clear_once(f"advice:{key}")
    except Exception as err:                           # noqa: BLE001
        warn_once(f"advice:{key}", f"could not publish the advice for {key}: {err}")


def main():
    # QUIET is set by the Dashboards tick: the plan barely moves between ticks, so saying it
    # out loud every few minutes would be ~100 log lines a day describing no change. Run by
    # hand it speaks normally.
    quiet = bool(globals().get("APPLIANCE_SCHEDULER_QUIET", False))
    try:
        indigo
    except NameError:
        log("This only runs inside Indigo, so the plan has been left as it was.")
        return
    gone = planned_last_time()
    try:
        plan_dict = build_plan()
    except sched.NoPlan as err:
        plan_dict = {"generated": datetime.now().isoformat(), "appliances": [],
                     "note": str(err)}
        gone = {}
        warn_once("no plan", str(err))
    else:
        clear_once("no plan")
    write_plan(plan_dict)
    for entry in plan_dict.get("appliances", []):
        gone.pop(entry["key"], None)
        set_advice(entry["key"], entry.get("message", ""))
        if not quiet:
            log(entry.get("message", ""))
    for key, label in gone.items():                    # its monitor is off, renamed or deleted
        if f"{key}_advice" in indigo.variables:
            set_advice(key, f"{label.capitalize()} is not being watched at the moment.")
    if not plan_dict.get("appliances") and plan_dict.get("note") and not quiet:
        log(plan_dict["note"])


# Called at module level, not under a __name__ guard: the Dashboards tick execs this file
# with a bare globals dict, so __name__ is not defined there and the guard would raise.
# A crash is left to the runner, which says it once and raises it if it lasts.
main()
