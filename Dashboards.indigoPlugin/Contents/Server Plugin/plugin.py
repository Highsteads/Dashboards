#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    plugin.py
# Description: Dashboards plugin — at startup, copies the HTML pages from the
#              plugin bundle into Indigo's `Web Assets/public/dashboards/`
#              folder so they are served WITHOUT HTTP Basic Auth (the IWS
#              `public/` namespace is the only path that bypasses auth).
#              Reads INDIGO_URL from IndigoSecrets.py and writes it into
#              `config.js` alongside the copied pages. The API key is NEVER
#              published (v1.20.0+) — browsers prompt once and store it in
#              localStorage, merged in by dashboards-auth.js.
#              Polls Dahua cameras in a background thread using HTTP Digest
#              auth (DAHUA_USER / DAHUA_PASS from IndigoSecrets.py) and writes
#              the JPEGs as cam-<ip>.jpg into the same public folder, so
#              cameras.html loads them same-origin with no browser auth.
#              Runs go2rtc, whose WebRTC relays each camera's H.264 to the
#              browser for live tiles, and a small HTTP server on port 8177
#              for the WebRTC signalling and the bootstrap routes. Tiles that
#              are not live poll the snapshots.
# Author:      CliveS & Claude Opus 5.6 (3.122.2, 3.122.1, 3.122.0, 3.121.2, 3.121.1); Codex GPT-6 (3.121.0); Claude Opus 5.6 (3.120.0, 3.119.2, 3.119.1); Claude Opus 5.6 (3.119.0); Claude Opus 5.6 (3.118.1); Claude Opus 5.6 (3.117.0); Claude Opus 5.6 (3.115.0); Claude Opus 5.6 (3.114.0); Claude Opus 5.6 (3.113.0); Claude Opus 5.6 (3.112.0); Claude Opus 5.6 (3.111.2); Claude Opus 5.6 (3.111.1); Claude Opus 5.6 (3.111.0); Claude Opus 5.6 (3.110.3); Claude Opus 5.6 (3.110.2); Claude Opus 5.6 (3.110.1); Claude Opus 5.6 (3.110.0); Claude Opus 5.6 (3.109.4); Claude Opus 5.6 (3.109.3); Claude Opus 5.6 (3.109.2); Claude Opus 5.6 (3.109.1); Claude Opus 5.6 (3.109.0); Claude Opus 5.6 (3.108.3); Claude Opus 5.6 (3.108.2); Claude Opus 5.6 (3.108.1); Claude Opus 5.6 (3.108.0); Claude Opus 5.6 (3.107.2); Claude Opus 5.6 (3.107.1); Claude Opus 5.6 (3.107.0); Claude Fable 5.2 (3.100.0); Claude Opus 5.5 (3.78.0-3.99.0); Claude Sonnet 5.5 (3.77.2); Claude Opus 5.5 (3.77.0); Claude Fable 5.2 (3.76.3-3.76.4); Claude Sonnet 5.5 (3.76.2); Claude Opus 5.5 (3.74.3-3.76.1); Claude Fable 5.2 (3.71.4-3.74.2); Claude Opus 5.5 (3.71.0-3.71.3); Claude Fable 5.2 (3.70.1-3.70.2); Claude Opus 5.5 (3.66.0-3.67.0, 3.70.0); Codex GPT-6 (3.65.0); Claude Opus 5.5 (3.63.0); Codex GPT-6 (3.62.0); Claude Opus 5 (3.17.0-3.20.0, 3.23.0); Claude Opus 5.5 (3.23.1-3.58.0); Claude Sonnet 5.5 (3.58.1); Claude Opus 5.5 (3.58.2); Claude Sonnet 5.5 (3.58.3, 3.59.0-3.59.1); Claude Opus 5.5 (3.59.3, 3.60.0); Claude Fable 5.1 (3.12.0-3.13.0); Claude Sonnet 5 (2.99.2); Claude Fable 5 (2.79.0); Claude Opus 5 (2.80-2.81, 2.84.0)
# Date:        01-01-2027
# Version:     3.122.2
#
# Version history: docs/changelog.md (what each release does, for users) and
# `git log` (why, for developers). The per-version engineering notes that sat
# here — over a thousand lines by v3.25.0 — were removed in v3.26.0; they are
# all in git history (`git show v3.25.0:"Dashboards.indigoPlugin/Contents/Server
# Plugin/plugin.py"`).

try:
    import indigo
except ImportError:
    pass

import collections
import hashlib
import json
import os
import queue
import re
import secrets as _stdlib_secrets   # stdlib token generator (NOT IndigoSecrets)
import shutil
import sys as _sys
import threading
import time
from datetime import datetime

# Capture cwd at module load time — Indigo sets cwd to Contents/Server Plugin/
# at launch. Storing now is more robust than calling os.getcwd() later in case
# any subsequent code changes the working directory.
SERVER_PLUGIN_DIR = os.getcwd()
CONTENTS_DIR      = os.path.dirname(SERVER_PLUGIN_DIR)

_sys.path.insert(0, SERVER_PLUGIN_DIR)
try:
    from plugin_utils import log_startup_banner
except ImportError:
    log_startup_banner = None
try:
    from plugin_utils import install_timestamp_filter
except ImportError:
    install_timestamp_filter = None

_sys.path.insert(0, "/Library/Application Support/Perceptive Automation")
from dash_secrets import (
    as_text,
    load as load_secrets,
    no_logins,
    problem as secrets_problem,
    secret,
)
# Weather extras (Sunset + today high/low on the hub Weather card).
# All three are optional — if absent the weather thread quietly skips.
OWM_API_KEY = secret("OWM_API_KEY")
LATITUDE = secret("LATITUDE", None)
LONGITUDE = secret("LONGITUDE", None)
# The PostgreSQL history credentials are read by history_mixin.py (v3.30.0).


# ============================================================
# Constants
# ============================================================

PLUGIN_ID         = "com.clives.indigoplugin.dashboards"
PLUGIN_VERSION = "3.122.2"

import logging
from dash_common import (  # noqa: E402
    as_bool,
    clean_floor_plan,
    clean_device_names,
    clean_night_check,
    is_garage_door,
    is_not_used,
    _safe_int_list,
    CAMERA_PASS_CLOSEST_S,
    CAMERA_POLL_SECONDS,
    CHARGER_BOOST_MAX_KWH,
    CHARGER_BOOST_MODES,
    CHARGER_DEVICE_TYPE,
    CHARGER_MODES,
    CHARGER_PLUGIN_ID,
    COLOUR_PRESETS,
    GO2RTC_BIN,
    INDEX_PATH,
    LEVOIT_COMMANDS,
    LEVOIT_DEVICE_TYPE,
    LEVOIT_PLUGIN_ID,
    levoit_allowed,
    PROXY_PORT,
    STAMP_CHANGE_WRITE_GAP,
    STAMP_FILENAME,
    STAMP_PERIOD_SECONDS,
    STAMP_QUIESCE_SECONDS,
    _COLOUR_LEVEL_KEYS,
    _detect_lan_ip,
    parse_trusted_subnets,
    dict_entries,
    _install_file_mirror,
    _parse_cameras,
    log,
    normalise_appliance_key,
    parse_camera_logins,
    normalise_deadline,
)


# ============================================================
# Plugin class
# ============================================================

# The plugin's features live in mixin modules beside this file (v3.30.0):
# plugin.py had grown past 9,000 lines. Plugin inherits every method, so each
# is still self.<name>, and Actions.xml still names the same callbacks.
# v3.32.0 moved the cameras, the settings store, page publishing, system
# health and the companion-script runner out as well, and the shared
# constants and log() helper into dash_common.py.
from alerts_mixin import AlertsMixin  # noqa: E402
from cameras_mixin import CamerasMixin  # noqa: E402
from carbon_mixin import CarbonMixin  # noqa: E402
from config_mixin import ConfigMixin  # noqa: E402
from doors_mixin import DoorsMixin  # noqa: E402
from dash_util import as_bool01, is_lock, next_wait  # noqa: E402
from device_list import DeviceListMixin  # noqa: E402
from energy_feed import TOO_OLD, EnergyFeedMixin, read_ask  # noqa: E402
from health_mixin import HealthMixin  # noqa: E402
from history_mixin import HistoryMixin  # noqa: E402
from insights_mixin import InsightsMixin  # noqa: E402
import automation_lists  # noqa: E402
import event_log  # noqa: E402
import heating_record  # noqa: E402
import house_diary  # noqa: E402
import open_since  # noqa: E402
from mains_mixin import MainsMixin  # noqa: E402
from plugs_mixin import PlugsMixin  # noqa: E402
from publish_mixin import PublishMixin  # noqa: E402
from recordings_mixin import RecordingsMixin  # noqa: E402
from savings_mixin import SavingsMixin  # noqa: E402
from scripts_mixin import ScriptsMixin  # noqa: E402
from trips_mixin import TripsMixin  # noqa: E402
from machines_mixin import MachinesMixin  # noqa: E402


class Plugin(CamerasMixin, ConfigMixin, DoorsMixin, PublishMixin, HealthMixin, ScriptsMixin,
             CarbonMixin, InsightsMixin, MainsMixin, HistoryMixin, AlertsMixin,
             PlugsMixin, SavingsMixin, RecordingsMixin, TripsMixin, MachinesMixin, DeviceListMixin, EnergyFeedMixin,
             indigo.PluginBase):
    cameras       = ()          # the running camera list; __init__ sets it
    swap_out_host = ""

    def __init__(self, pluginId, pluginDisplayName, pluginVersion, pluginPrefs):
        super().__init__(pluginId, pluginDisplayName, pluginVersion, pluginPrefs)
        # Whether Indigo held any prefs for this plugin BEFORE this start wrote
        # one (3.46.0). Taken first: the camera-login record below writes
        # cameraLoginHosts on a first start, and read after that, every new
        # install looked like an old one and kept the key auto-seed on.
        _prefs_history = self._prefs_have_history(pluginPrefs)

        self.timestamp_enabled = as_bool(pluginPrefs.get("timestampEnabled"), True)
        if install_timestamp_filter:
            self._ts_filter = install_timestamp_filter(self, enabled=self.timestamp_enabled)
        else:
            self._ts_filter = None

        # Everything the module log() helper sends to the shared event log is
        # copied into this plugin's own log file too, so one file holds a fault
        # and the routine narration around it. See _install_file_mirror.
        _install_file_mirror(getattr(self, "plugin_file_handler", None))

        # Credentials: IndigoSecrets.py first, PluginConfig fields as the
        # documented fallback — resolved by the ONE helper the menu reload and
        # the Configure save also use (v3.27.0; this block was a second copy).
        # A blank URL means the local server (v2.95.2).
        secrets_mod, slip = load_secrets()
        self._no_secrets_at_start = bool(slip)
        if slip:
            log(f"{slip} Dashboards has started with what is in Plugins > Dashboards > Configure, "
                f"so a login or a key kept only in that file is missing, and an alert may not reach "
                f"your phone. Put the line right, then restart the plugin.", level="ERROR")
        self._resolve_credentials(pluginPrefs, secrets_mod)
        # Log level (v2.36.0 — the PluginConfig field existed but was never
        # applied). Guarded coerce; bad/blank value falls back to INFO.
        self._apply_log_level(pluginPrefs.get("logLevel", 20))

        # ONE settings store (v3.27.0): dashboards_config.json, written by the
        # Settings page, held in memory as self.cfg_store and read from nowhere
        # else. On the first start without it, the legacy IndigoSecrets
        # DASHBOARDS_* keys and Configure fields are imported into it once.
        # Until then there were two paths, every consumer branched between
        # them, and some re-read the file from disk while others did not.
        self.cfg_store = self._load_config_store()
        # Read BEFORE the legacy import below creates the store: whether this
        # install has run before decides the key auto-seed default (3.46.0).
        _existing_install = bool(self.cfg_store) or bool(self._store_unreadable)
        # Only when the file is ABSENT. A present but unreadable one has been
        # set aside and logged, and importing over it would save. Nor while
        # IndigoSecrets.py cannot be read: the import is made once, and would
        # leave out for good whatever that file holds (3.109.1).
        if not self.cfg_store and not self._store_unreadable:
            self._import_waits = self._no_secrets_at_start
            if not self._import_waits:
                self.cfg_store = self._import_legacy_config(pluginPrefs)
        store = self.cfg_store

        # Cameras (plugin state since 3.32.0; a module global before, which
        # every test had to monkeypatch and no mixin could see). This is the
        # RUNNING list: a Settings save changes the store, not this, until
        # the next restart.
        self.cameras = self._vet_cameras(_parse_cameras(store.get("cameras") or []))
        # Default swap-out = last entry in the list (the cam most likely to be
        # safe to drop from the live pool), unless Settings names one.
        # Coerced, not trusted (review 26-11-2026): a hand edit that made any
        # of these the wrong type raised here, in __init__, and the plugin did
        # not start. The wrong type reads as not set.
        _swap = store.get("swapOutHost")
        swap_pref = _swap.strip() if isinstance(_swap, str) else ""
        self.swap_out_host = swap_pref if swap_pref else (
            self.cameras[-1]["host"] if self.cameras else "")

        # Which addresses the shared camera login may be sent to (3.46.0; see
        # CamerasMixin.cam_login_hosts). Never recorded = the first start of
        # this version: approve what is running now, so nothing breaks.
        self.cam_login_hosts = self._parse_login_hosts(pluginPrefs.get("cameraLoginHosts"))
        if self.cam_login_hosts is None:
            self._record_camera_login_hosts([c["host"] for c in self.cameras], "first start")

        _main = store.get("mainCameras")
        self.main_cameras = [h for h in _main if isinstance(h, str)] if isinstance(_main, (list, tuple)) else []
        extras = store.get("roomExtras")
        self.room_extras = extras if isinstance(extras, dict) else {}

        # Guest tier (v2.1.0): read-only token + per-tile PIN policy.
        self.guest_token  = self._load_guest_token()
        self.control_pin  = str(store.get("controlPin") or "")
        _pins = store.get("pinRequired")
        self.pin_required = _safe_int_list(_pins) if isinstance(_pins, (list, tuple)) else []
        # Bootstrap key auto-seed (v2.36.0). On, it hands the full API key to
        # any private-source browser on first visit — a visitor's phone on the
        # Wi-Fi in a private tab included. Off, /bootstrap 403s and devices
        # pair via the one-time setup links (menu: Generate One-Time Setup
        # Link) instead, which is what makes the guest boundary real.
        # 3.46.0: OFF for a new install. An existing install keeps whatever it
        # had: a stored value is used as it is, and one that never stored it
        # (Configure not saved since before 2.36.0) keeps the old default of on,
        # which is then written down so it never flips silently, with a
        # one-time notice recommending the switch. See _bootstrap_seed_pref.
        self.bootstrap_key_seed = self._settle_bootstrap_seed(
            pluginPrefs, existing=_existing_install or _prefs_history)
        # Extra networks the :8177 server trusts besides this Mac's own,
        # loopback and Tailscale (3.60.0, audit DB-R1). Blank by default.
        self.trusted_subnets_text = str(pluginPrefs.get("trustedSubnets", "") or "").strip()

        # Routine activity narration (06-09-2026). OFF means the file copies,
        # page syncs and poller/proxy/go2rtc start-stop lines are written at
        # Debug, which normally means this plugin's OWN log only - normally,
        # because the Log Level pref sets the event log's floor and at Debug it
        # lets them through regardless. This checkbox is one of the two
        # switches on them, not the only one; see _apply_log_level. They are
        # the lines that grow: measured over
        # 31-Aug to 05-Sep-2026 the plugin wrote 614 Info lines to the shared
        # Indigo event log and about 490 of them were these, narrating work
        # Indigo already brackets with its own "Starting plugin" / "Stopped
        # plugin" pair. Thirteen is the high mark, not the constant: counted
        # off the dated Events.txt files on 06-09-2026, the six most recent
        # restarts produced 13, 13, 13, 10, 11 and 11 Dashboards Info lines,
        # because several of them (the since-removed Domio copy, the stale-file removal, the
        # go2rtc asset mirror) only speak when they had something to do.
        # Warnings and errors
        # are NEVER routed through this - Log_Error_Watch.py reads the event
        # log and nothing else, so a fault that only lands in a plugin file
        # is a fault nobody is watching.
        self.log_activity = as_bool(pluginPrefs.get("logActivityToEventLog"), False)

        # Favourites (v2.10.0): one-tap device/scene tiles pinned to the top of
        # the hub. Edited in Settings, stored in dashboards_config.json, and
        # published into config.js (just ids + labels — not secret) so the hub
        # reads them straight from window.INDIGO_CONFIG with no extra fetch.
        self.favourites = self._stored_dicts(store, "favourites")

        # Custom links (v2.x): full-size hub tiles that open an arbitrary URL in a
        # new tab — e.g. the MQTT Explorer page, a Grafana board, a router admin
        # page. {title, url, desc?, icon?}. Edited in Settings, stored in
        # dashboards_config.json, published into the public config.js. The URL is
        # NOT secret (just a link); never put a token in it — the target page
        # handles its own auth.
        self.custom_links = self._stored_links(store)

        # LAN IP — used by the go2rtc WebRTC config and the startup log line.
        # Detect once at __init__; the hostname doesn't change at runtime.
        self.lan_ip = _detect_lan_ip()


        # Startup banner moved to showPluginInfo on demand (revised 25-May-2026 per Jay).

    def _secrets_state(self):
        # v1.20.0: the key is no longer published in config.js regardless of
        # where it lives — browsers prompt once and keep it in localStorage.
        # This string is informational only (Show Plugin Info / config.js note).
        if secret("INDIGO_API_KEY"):
            return "INDIGO_API_KEY in IndigoSecrets (not published — browser prompts)"
        if secret("CLAUDEBRIDGE_BEARER_TOKEN"):
            return "CLAUDEBRIDGE_BEARER_TOKEN in IndigoSecrets (not published — browser prompts)"
        return "no key in IndigoSecrets — browser prompts"

    def _camera_state(self):
        own = len(self.cam_logins or {})
        own_txt = f", {own} with a login of {'its' if own == 1 else 'their'} own" if own else ""
        if self.cam_user and self.cam_pass:
            return f"{len(self.cameras)} configured (shared login set{own_txt})"
        if self._cameras_can_stream():
            return f"{len(self.cameras)} configured (no shared login{own_txt})"
        return f"{len(self.cameras)} configured but no camera login is set"

    # Script Ticker (v3.31.0): a small plugin that runs the companion scripts
    # on its own. While it is RUNNING Dashboards leaves them to it; the moment
    # it is not (stopped, crashed, never installed) Dashboards runs them
    # itself, so a script is never left unrun and never run by both.
    _TICKER_PLUGIN_ID = "com.clives.indigoplugin.scriptticker"

    # --------------------------------------------------------
    # Scenes map (action groups by folder) — v1.21.0
    # --------------------------------------------------------

    def _hidden_scenes(self):
        """The scenes hide-list from the settings store, as a set of strings."""
        return self._parse_hidden((getattr(self, "cfg_store", None) or {}).get("hiddenScenes") or [])

    @staticmethod
    def _parse_hidden(src):
        """A hide-list given as a JSON string or a list -> set of strings."""
        if isinstance(src, str):
            s = src.strip()
            if not s:
                return set()
            try:
                src = json.loads(s)
            except Exception as exc:
                log(f"[Scenes] hide-list is not valid JSON ({exc}) — ignoring",
                    level="WARNING")
                return set()
        try:
            return {str(x) for x in src}
        except Exception:
            return set()

    # The first line of a description, no longer than a row can show.
    _SCENE_ABOUT_MAX = 120

    def _build_scenes_json(self):
        """Read Indigo's action groups into the copy that the scenes message
        sends: by folder, without those on the hide-list, which are counted and
        never named. Until 3.114.0 this was scenes.json in /public, where
        anybody on the network could read the names with no key (F-218)."""
        try:
            hidden = self._hidden_scenes()
            folder_names = {}
            try:
                for f in indigo.actionGroups.folders:
                    folder_names[f.id] = f.name
            except Exception:
                pass
            groups, out = {}, 0
            for ag in indigo.actionGroups:
                folder = folder_names.get(ag.folderId, "")
                # A scene in no folder has always been hidden as folder:General.
                if (ag.name in hidden or str(ag.id) in hidden
                        or f"folder:{folder or 'General'}" in hidden):
                    out += 1
                    continue
                about = getattr(ag, "description", "")
                lines = about.strip().splitlines() if isinstance(about, str) else []
                about = lines[0].strip() if lines else ""
                if len(about) > self._SCENE_ABOUT_MAX:
                    about = about[:self._SCENE_ABOUT_MAX - 1].rstrip() + "\u2026"
                groups.setdefault(folder, []).append({"id": ag.id, "name": ag.name, "about": about})
            # Built whole, then put in place: a page may be reading the old one.
            self._scenes_copy = {
                "folders": [
                    {"name": name, "folder": bool(name),
                     "scenes": sorted(items, key=lambda s: s["name"].lower())}
                    for name, items in sorted(groups.items(), key=lambda kv: (not kv[0], kv[0].lower()))
                ],
                "hidden": out,
            }
        except Exception as exc:
            log(f"[Scenes] the action groups could not be read: {exc}", level="WARNING")

    def _remove_public_scenes(self):
        """Take out the scenes.json that a version before 3.114.0 left in
        /public (F-218). The page sync leaves every .json alone, so it has to
        go by name."""
        try:
            path = os.path.join(self._public_dashboards_dir(), "scenes.json")
            if os.path.isfile(path):
                os.remove(path)
                self.logger.info("[Scenes] removed the public scenes.json: the names of the "
                                 "action groups go to a signed-in browser only now")
        except OSError as exc:
            self.logger.warning(f"[Scenes] could not remove the public scenes.json: {exc}")

    # --------------------------------------------------------
    # Rooms map (Lights / Motion / Radiators / Windows / Extras)
    # --------------------------------------------------------

    # Which Indigo device folders are surfaced as dashboard rooms. Anything
    # else (ESPHome / MQTT / RAMSES / Z_Not_Used / Server Room / etc.) is
    # ignored except for the radiator-by-name pass below.
    # Overridable via the config store's optional `roomFolders` list (Settings
    # raw-JSON hatch) — the tuple below is the fallback and, being one house's
    # folder names, produces an EMPTY rooms.json on any other install unless
    # overridden. The rooms.json builder reads _room_folders(), not this.
    ROOM_FOLDERS = (
        "Bathroom", "Bedroom 1", "Bedroom 2", "Bedroom 3",
        "Conservatory", "Dining Room", "Drive", "En Suite",
        "Garage", "Garden", "Hall", "Kitchen", "Living Room", "Utility Room",
    )

    # The auto-classified sections of a room, in one place (v3.27.0) — the
    # same six-name tuple used to be written out seven times.
    ROOM_SECTIONS = ("lights", "motion", "radiators", "windows", "sensors", "extras")

    def _room_folders(self):
        try:
            rf = (getattr(self, "cfg_store", None) or {}).get("roomFolders")
            if isinstance(rf, list) and rf:
                return tuple(str(x) for x in rf)
        except Exception:
            pass
        return self.ROOM_FOLDERS
    # Device classification — used by _build_rooms_json. Keep these short
    # and tweak them based on what gets miscategorised in your install.
    _LIGHT_WORDS    = ("light", "lights", "lamp", "lamps", "spot", "spots",
                       "bulb", "led", "strip", "spotlight", "spotlights")
    _MOTION_WORDS   = ("motion", "presence", "occupancy", "pir")
    _OCCUPANCY_TYPES = ("z2mOccupancySensor",)
    _CONTACT_TYPES   = ("z2mContactSensor", "zwContactSensorType")
    # Device types that look like sensors to the framework but are actually
    # input controls (wall remotes, scene buttons). They publish onState
    # transitions on press but aren't continuous-state sensors — they don't
    # belong in Windows & Doors, Motion or any auto-classified section even
    # when their friendly name happens to contain "door" / "window".
    _BUTTON_TYPES    = ("z2mButton",)
    # Devices we always ignore — backend plumbing, not user-facing controls.
    _SKIP_TYPES = (
        "homeKitBridgeDevice",   # HomeKit bridges (1 per room, internal)
        "z2mRepeater",            # Z2M signal repeaters
        "timer",                  # Indigo built-in timers
        "damGroup",               # Device Activity Monitor groups
    )
    # Contact-sensor exclusions by keyword (freezer/fridge aren't windows).
    _SKIP_CONTACT_WORDS = ("freezer", "fridge")
    # Names containing these aren't lights even if they're a DimmerDevice.
    _NOT_LIGHT_WORDS = ("fan",)

    @staticmethod
    def _has_word(name, words):
        toks = set(name.lower().replace("-", " ").split())
        return any(w in toks for w in words)

    @staticmethod
    def _not_used(dev):
        """For the mixins: a device whose name says NOT USED (3.84.0)."""
        return is_not_used(getattr(dev, "name", ""))

    def _classify_device(self, dev):
        """Return one of: 'light', 'motion', 'radiator', 'window', 'sensor',
        'extras', None. None means skip entirely (HK bridge etc.). Radiator
        classification is done separately in _build_rooms_json because it
        needs name-prefix matching across all folders, not just room ones."""
        typ = dev.deviceTypeId or ""
        if typ in self._SKIP_TYPES:
            return None
        # A device named NOT USED is on no page (3.84.0).
        if is_not_used(dev.name):
            return None
        cls  = dev.__class__.__name__
        name = dev.name or ""
        # Dimmers are lights unless explicitly disallowed (fan etc.)
        if cls == "DimmerDevice" and not self._has_word(name, self._NOT_LIGHT_WORDS):
            return "light"
        # Relay devices need a light keyword in the name to qualify.
        if cls == "RelayDevice" and self._has_word(name, self._LIGHT_WORDS):
            return "light"
        # A name alone is not enough (3.73.13). The same three tests the window
        # rule below has always applied: an output is not a sensor, a wall
        # remote is not a sensor, and a real binary sensor says it has an on
        # state. Without them a relay named "... Water Heater" was drawn as a
        # leak sensor that read Wet whenever it was on, and a multisensor's
        # luminance child with "Motion" in its name as a motion tile. A device
        # whose TYPE says occupancy needs none of this.
        named_sensor = (cls not in ("RelayDevice", "DimmerDevice")
                        and typ not in self._BUTTON_TYPES
                        and getattr(dev, "supportsOnState", False) is True)
        # Motion / presence sensors — also catches Z-Wave occupancy + radars.
        if typ in self._OCCUPANCY_TYPES or (named_sensor and self._has_word(name, self._MOTION_WORDS)):
            return "motion"
        # Water/leak sensors — binary alert state, sharing the motion-style tile
        # but the renderer auto-switches the label wording to Wet / Dry.
        if named_sensor and self._has_word(name, ("water", "leak")):
            return "motion"
        # Window / door contacts — match by deviceTypeId OR by name keyword so
        # we catch z2mSensor-typed contacts that don't have the explicit
        # z2mContactSensor type. Checked BEFORE the temp+humidity rule because
        # z2m sensor devices frequently expose dummy temperature/humidity
        # states (often 0.0) — a window contact would otherwise be mistaken
        # for an environment sensor.
        #
        # IMPORTANT: gate this on multiple "not a real contact" checks. The
        # name keyword "door"/"window" is necessary but not sufficient —
        # plenty of devices contain those words without being contact
        # sensors:
        #   - Relay/Dimmer outputs (Shelly garage-door relay, virtual
        #     opener) — already classified as light or extras above
        #   - z2mButton wall remotes (e.g. "Hall Garage Door Opener")
        #   - Z-Wave value sensors (zwValueSensorType e.g. "Front Door
        #     Luminance", "Front Door Temperature") — those expose
        #     sensorValue not onState, so onState is null and the page
        #     would render them as permanently "Closed".
        # A genuine contact ALWAYS exposes a boolean onState — that's the
        # tightest filter we have.
        is_output      = cls in ("RelayDevice", "DimmerDevice")
        is_button      = typ in self._BUTTON_TYPES
        supports_onst  = getattr(dev, "supportsOnState", False) is True
        if (not is_output) and (not is_button) and supports_onst \
                and (typ in self._CONTACT_TYPES
                     or self._has_word(name, ("contact", "window", "door"))) \
                and not any(w in name.lower() for w in self._SKIP_CONTACT_WORDS):
            return "window"
        # Continuous-value environment sensors — must have BOTH temperature
        # AND humidity states (the contact check above already filtered out
        # window/door sensors that happen to expose those keys too).
        states = getattr(dev, "states", {}) or {}
        if "temperature" in states and "humidity" in states:
            return "sensor"
        return "extras"

    def _build_rooms_json(self):
        """Walk indigo.devices.folders, classify every device, and write a
        rooms.json file into the dashboards public folder. The page-side
        room.html template reads this to know which device IDs to render in
        each section per room.

        Radiators are special — they live in a single shared "RAMSES" folder
        (Evohome zones) rather than per-room folders. We assign them to the
        room whose name appears as a prefix in the device name (e.g. "Hall
        Bedroom Radiator" → Hall, "Living Room Door Radiator" → Living Room).
        Longest-prefix-wins so "Living Room" beats "Living" if both exist."""
        room_folders = self._room_folders()
        # Build folder_id → room name only for the configured room folders.
        try:
            folder_to_room = {
                f.id: f.name for f in indigo.devices.folders.iter()
                if f.name in room_folders
            }
        except Exception as exc:
            log(f"[Rooms] Folder enumeration failed: {exc}", level="WARNING")
            return

        rooms = {n: {"lights": [], "motion": [], "radiators": [],
                     "windows": [], "sensors": [], "extras": [], "cameras": []}
                 for n in room_folders}
        room_names_sorted = sorted(room_folders, key=len, reverse=True)

        # Cameras that opted into a room get attached here. Each camera dict
        # carries its own host/name/vendor — the room template uses host to
        # find the snapshot and name as the tile label.
        # `room` may be a single string ("Garage") OR a list (["Garage",
        # "Hall"]) so one camera can surface on multiple room pages — useful
        # when a camera is logically attached to one room's hardware but
        # operationally interesting to another (e.g. the Inside Garage cam
        # also lives on Hall because the Hall has the soft garage-door tile).
        for cam in self.cameras:
            r = cam.get("room")
            if isinstance(r, str):
                cam_rooms = [r.strip()] if r.strip() else []
            elif isinstance(r, (list, tuple)):
                cam_rooms = [str(x).strip() for x in r if str(x).strip()]
            else:
                cam_rooms = []
            for room in cam_rooms:
                if room in rooms:
                    rooms[room]["cameras"].append({
                        "host": cam["host"],
                        "name": cam["name"],
                    })

        # Pass 1: radiators by name-prefix (regardless of folder).
        radiator_ids = set()
        for d in indigo.devices.iter():
            if is_not_used(d.name):
                continue
            if not ("setpointHeat" in d.states or "setpoint" in d.states):
                continue
            for room in room_names_sorted:
                if d.name.startswith(room + " ") or d.name == room:
                    rooms[room]["radiators"].append(d.id)
                    radiator_ids.add(d.id)
                    break

        # Pass 2: classify everything else by folder.
        for d in indigo.devices.iter():
            if d.id in radiator_ids:
                continue
            room = folder_to_room.get(d.folderId)
            if not room:
                continue
            cat = self._classify_device(d)
            if cat is None:
                continue
            key = {"light":  "lights",  "motion":  "motion",
                   "window": "windows", "sensor":  "sensors",
                   "extras": "extras"}[cat]
            rooms[room][key].append(d.id)

        # Sections are sorted ONCE, after the extras merge below (a sort here
        # as well was thrown away by that one until v3.27.0). Cameras keep the
        # order they are listed in Settings: "what I wrote, in that order".

        # Merge per-room extras (DASHBOARDS_ROOM_EXTRAS) into the payload.
        # Order of operations:
        #   1. hideDeviceIds — drop devices from every auto-classified section
        #      (these get rendered as custom widgets, e.g. door contacts feed
        #      the door tile and shouldn't also appear under Windows & Doors)
        #   2. include — add specific device IDs to a named section even when
        #      the auto-classifier doesn't put them there (e.g. a Shelly plug
        #      that's a "charger", or a Z2M button you want surfaced under
        #      Motion to see last-pressed)
        #   3. doors — pass-through to the page template
        #   4. sortOrder — a device listed under a section that the classifier
        #      dropped into extras (a rename, say) goes back to that section
        # Sort happens AFTER this so manually-included devices land in the
        # right alphabetical position.
        self._merge_room_extras(rooms)
        self._fans_are_switches(rooms)

        # Re-sort sections after include-merge so manually-added IDs slot in
        # alphabetically next to the auto-classified ones — UNLESS the room
        # config supplies a `sortOrder` map for that section, in which case
        # the listed IDs land first in the given order and any unlisted IDs
        # fall in alphabetically behind them. Useful when the alphabetical
        # default produces an unintuitive grouping (e.g. Conservatory wants
        # both windows first and then both doors, not Left-Outside-Right-
        # Sliding interleaved).
        self._sort_room_sections(rooms)
        try:
            self._open_since_follow(rooms)       # 3.74.0: which sensors to time
        except Exception as exc:
            self.logger.debug(f"[Open] could not follow the contact sensors: {exc}")

        # "sig" (3.110.0): a short fingerprint of the rooms. changed.stamp
        # carries the same one, so an open page can tell that a device has
        # joined or left a room and read this file again, without a reload.
        sig = hashlib.sha256(json.dumps(rooms, sort_keys=True).encode("utf-8")).hexdigest()[:12]
        payload = {
            "_writeTs": time.time(),
            "sig":      sig,
            "rooms":    rooms,
        }

        try:
            path = os.path.join(self._public_dashboards_dir(), "rooms.json")
            self._write_json_if_changed(path, payload, indent=2)
            self._rooms_sig = sig       # only once the file says it too
        except Exception as exc:
            log(f"[Rooms] rooms.json write failed: {exc}", level="WARNING")
        return payload   # also return it so callers (e.g. timeline) can use it


    def _stored_dicts(self, store, key):
        """A list setting read at load, keeping only its object entries and
        WARNING about the rest (review 24-09-2026). The Settings save refuses
        such entries; a hand-edited file does not, and config.js's build then
        raised in startup() before the proxy, go2rtc or the liveness stamp."""
        keep, dropped = dict_entries(store.get(key))
        if dropped:
            log(f"[Config] ignoring {dropped} entr{'y' if dropped == 1 else 'ies'} in "
                f"'{key}' in dashboards_config.json that {'is' if dropped == 1 else 'are'} "
                f"not an object. Save the Settings page to tidy the file.", level="WARNING")
        return keep

    def _stored_links(self, store):
        """Your links as saved, with a WARNING when an address in one holds a
        login (3.109.1): config.js, which carries the list, needs no key."""
        links = self._stored_dicts(store, "customLinks")
        if any(no_logins(str(l.get("url") or ""), link=True) != str(l.get("url") or "") for l in links):
            log("[Config] An address in Your links holds a user name, a password or a token. That list can "
                "be read without a key, so the address is sent out without it. Take it out in Settings, "
                "and let the page ask for its own login.", level="WARNING")
        return links

    def _fans_are_switches(self, rooms):
        """A fan with speeds has an on and an off and is no light, so it stands
        with its room's switches (3.110.0); no page drew it before. Only one
        that Settings has put nowhere else, and that is not hidden: those have
        left `extras` by now."""
        for room in rooms.values():
            fans = []
            for i in room["extras"]:
                try:
                    if indigo.devices[i].__class__.__name__ == "SpeedControlDevice":
                        fans.append((indigo.devices[i].name.lower(), i))
                except Exception:
                    continue                # one of its ids is of a device that has gone
            if fans:
                room["switches"] = (room.get("switches") or []) + [i for _, i in sorted(fans)]
                room["extras"] = [i for i in room["extras"] if i not in room["switches"]]

    def _sort_room_sections(self, rooms):
        """Sort every room's sections, honouring each room's sortOrder.

        One room at a time (review 24-09-2026), as _merge_room_extras is: a
        fault in one room is warned about once and costs that room its order,
        never the rooms after it."""
        extras_cfg = self.room_extras if isinstance(self.room_extras, dict) else {}

        def name_of2(i):
            # Total (review 24-09-2026): a pinned id whose device has since
            # been deleted sorts last instead of raising. It used to raise out
            # of one try around EVERY room, so one stale id silently stopped
            # sorting for that room and all the rooms after it.
            try:
                return (0, (indigo.devices[i].name or "").lower())
            except Exception:
                return (1, str(i))

        for room_name, room in rooms.items():
            try:
                cfg = extras_cfg.get(room_name)
                if not isinstance(cfg, dict):      # already warned about by the merge
                    cfg = {}
                sort_order = cfg.get("sortOrder") or {}
                for k in self.ROOM_SECTIONS:
                    explicit = sort_order.get(k) if isinstance(sort_order, dict) else None
                    if isinstance(explicit, (list, tuple)) and explicit:
                        # Listed-first (in the given order), then anything
                        # not listed sorted alphabetically by device name.
                        listed = [i for i in explicit if i in room[k]]
                        rest   = sorted(
                            (i for i in room[k] if i not in listed),
                            key=name_of2,
                        )
                        room[k] = listed + rest
                    else:
                        room[k].sort(key=name_of2)
            except Exception as exc:
                self._warn_room_extras(room_name, f"sorting failed, {type(exc).__name__}: {exc}")

    def _merge_room_extras(self, rooms):
        """Apply each room's roomExtras entry to its record in `rooms`.

        One room at a time (v3.25.0): a single entry of the wrong shape used to
        raise out of the whole build, every 30 s, so rooms.json went stale for
        EVERY room. Now only that room loses its extras, and the log says so."""
        extras_cfg = self.room_extras if isinstance(self.room_extras, dict) else {}
        for room_name, room_data in rooms.items():
            cfg = extras_cfg.get(room_name) or {}
            if not isinstance(cfg, dict):
                self._warn_room_extras(
                    room_name, f"its settings are a {type(cfg).__name__}, not an object")
                continue
            try:
                self._apply_room_extras(room_data, cfg)
            except Exception as exc:
                self._warn_room_extras(room_name, f"{type(exc).__name__}: {exc}")

    def _write_json_if_changed(self, path, payload, indent=None):
        """Write a rebuilt JSON file only when its content moved (v3.27.0).

        rooms.json is rebuilt every 30 s and was rewritten every time, because
        the `_writeTs` stamp inside it always changed. Nothing reads that
        stamp, so it is left out of the comparison: the file, and its mtime,
        now change when the rooms do. A missing file is always written."""
        body = {k: v for k, v in payload.items() if k != "_writeTs"}
        sig = json.dumps(body, sort_keys=True)
        memo = self.__dict__.setdefault("_json_written", {})
        if memo.get(path) == sig and os.path.isfile(path):
            return False
        self._write_atomic(path, json.dumps(payload, indent=indent).encode("utf-8"))
        memo[path] = sig
        return True

    def _warn_room_extras(self, room_name, why):
        """WARN once per room and fault for this plugin run, not every 30 s."""
        seen = self.__dict__.setdefault("_room_extras_warned", set())
        if (room_name, why) in seen:
            return
        seen.add((room_name, why))
        self.logger.warning(
            f"[Rooms] ignoring the extra settings for room '{room_name}': {why}. "
            f"Fix it on the Settings page; the other rooms are unaffected.")

    def _apply_room_extras(self, room_data, cfg):
        """Merge one room's roomExtras entry into its rooms.json record.

        Moved out of _build_rooms_json in v3.25.0 so a fault in one room is
        caught per room. See the order-of-operations note at the call site."""
        # (1) hide
        hide_ids = set(cfg.get("hideDeviceIds") or [])
        if hide_ids:
            for k in self.ROOM_SECTIONS:
                room_data[k] = [i for i in room_data[k] if i not in hide_ids]
        # (2) include — append; dedupe per section; also pull the same
        # ID out of `extras` so it doesn't appear twice when rooms.json
        # is inspected (extras isn't rendered today, but cleaner this way).
        include = cfg.get("include") or {}
        if isinstance(include, dict):
            all_pinned = set()
            for section, ids in include.items():
                if section not in self.ROOM_SECTIONS:
                    continue
                if not isinstance(ids, (list, tuple)):
                    continue
                existing = set(room_data[section])
                for did in ids:
                    if isinstance(did, int) and did not in existing:
                        room_data[section].append(did)
                        existing.add(did)
                        all_pinned.add(did)
            # Drop included IDs from extras unless extras was itself the target.
            if "extras" not in include:
                room_data["extras"] = [i for i in room_data["extras"]
                                       if i not in all_pinned]
        # (2c) appliances — read-only paired tiles (power meter + cycle
        # state virtual) for things like the washing machine / tumble
        # dryer. Pass-through; the room template renders them in a
        # dedicated "Appliances" section.
        appliances = cfg.get("appliances") or []
        if appliances:
            room_data["appliances"] = list(appliances)
        # (2d) tv — list of device IDs that should appear in a "TV"
        # section as toggleable light-style tiles (Sony TV + Sonos
        # speakers in the Living Room). Render uses the same tile shape
        # as lights but lives under its own header with an All On/Off.
        tv_ids = cfg.get("tv") or []
        if isinstance(tv_ids, (list, tuple)) and tv_ids:
            room_data["tv"] = [int(i) for i in tv_ids
                               if isinstance(i, int)]
        # (2e) plugs — mains sockets / smart plugs rendered as toggleable
        # tiles under their own "Plugs & Sockets" header (same tile shape
        # as Lights/TV). A socket is not a light: keeping them separate
        # stops the hub tile counting a garage socket as "1 light on"
        # (CliveS, 13-Jul-2026). Pinned ids are removed from the
        # auto-classified sections so they can't appear twice.
        plug_ids = cfg.get("plugs") or []
        if isinstance(plug_ids, (list, tuple)) and plug_ids:
            plugs_clean = [int(i) for i in plug_ids if isinstance(i, int)]
            if plugs_clean:
                room_data["plugs"] = plugs_clean
                pinned = set(plugs_clean)
                for k in self.ROOM_SECTIONS:
                    room_data[k] = [i for i in room_data[k]
                                    if i not in pinned]
        # (2f) fire — the living room fire, and anything else of that
        # shape: an on/off appliance that is neither a light nor a socket.
        # Same toggleable tile as Lights/TV/Plugs under its own "Fire"
        # header. It is deliberately NOT pinned into `lights`: a fire is
        # not a light, and counting one would put "1 light on" on the hub
        # tile for a lit fire — the same reasoning that gave sockets their
        # own section (CliveS, 13-Jul-2026). Pinned ids are pulled out of
        # the auto-classified sections so they cannot appear twice; the
        # fire lands in `extras` by default, which nothing renders, which
        # is why it was invisible until now.
        fire_ids = cfg.get("fire") or []
        if isinstance(fire_ids, (list, tuple)) and fire_ids:
            fire_clean = [int(i) for i in fire_ids if isinstance(i, int)]
            if fire_clean:
                room_data["fire"] = fire_clean
                pinned = set(fire_clean)
                for k in self.ROOM_SECTIONS:
                    room_data[k] = [i for i in room_data[k]
                                    if i not in pinned]
        # (2h) switches (3.83.0) — any other on/off device that is not a
        # light, a socket or the fire: a floor-heating switch, an extractor
        # fan. Same toggleable tile under its own "Switches" header, and never
        # counted as a light, here or on the menu, hub or floor plan. Pinned
        # ids leave the auto-classified sections so they cannot appear twice,
        # a "Force into Lights" pin included.
        switch_ids = cfg.get("switches") or []
        if isinstance(switch_ids, (list, tuple)) and switch_ids:
            switch_clean = [int(i) for i in switch_ids if isinstance(i, int)]
            if switch_clean:
                room_data["switches"] = switch_clean
                pinned = set(switch_clean)
                for k in self.ROOM_SECTIONS:
                    room_data[k] = [i for i in room_data[k]
                                    if i not in pinned]
        # (2g) openLoop — devices whose state is a BELIEF, not a reading.
        # The living room fire is a one-way RF relay: onOffState is only
        # what was last transmitted, so if it is lit from its own handset
        # Indigo still says off. Such a device must not get a vote in any
        # decision DERIVED from state — notably whether the Lights section's
        # bulk button offers "All On" or "All Off" — because one unreadable
        # device would otherwise veto the button the user wanted. It is
        # still COMMANDED with everything else, so an "All Off" reaches it
        # whatever anyone believes. A vote in the command, not in the
        # decision.
        open_loop = cfg.get("openLoop") or []
        if isinstance(open_loop, (list, tuple)) and open_loop:
            clean_ol = [int(i) for i in open_loop if isinstance(i, int)]
            if clean_ol:
                room_data["openLoop"] = clean_ol
        # (2h) mainLight — lights the room's bulk "All On / All Off" must
        # LEAVE ALONE. The room's main light, typically: you want the lamps
        # off in one press without also killing the ceiling light, or on
        # without it blazing.
        #
        # Deliberately NOT pinned out of `lights` the way plugs and fire
        # are: it is still a light, it still renders as its own tile, and
        # it is still switchable on its own. The only thing it is out of is
        # the group. That is the whole distinction — plugs and fire are a
        # different KIND of thing and get their own section, this is the
        # same kind of thing held back from one action.
        main_light = cfg.get("mainLight") or []
        if isinstance(main_light, (list, tuple)) and main_light:
            clean_ml = [int(i) for i in main_light if isinstance(i, int)]
            if clean_ml:
                room_data["mainLight"] = clean_ml
        # (3) doors
        doors = cfg.get("doors") or []
        if doors:
            room_data["doors"] = self._doors_for_page(doors)
            # Auto-hide the devices that feed the door tile (relay openers
            # and status contact sensors) so they don't ALSO show up as
            # stray tiles in Lights / Windows & Doors. Saves the user
            # having to repeat those IDs under hideDeviceIds.
            auto_hide = set()
            for d in doors:
                if not isinstance(d, dict):
                    continue
                for rid in (d.get("relayIds") or []):
                    if isinstance(rid, int):
                        auto_hide.add(rid)
                sc = d.get("statusContactId")
                if isinstance(sc, int):
                    auto_hide.add(sc)
            if auto_hide:
                for k in self.ROOM_SECTIONS:
                    room_data[k] = [i for i in room_data[k]
                                    if i not in auto_hide]
        # (4) sortOrder keeps a listed device in its section (3.59.3). A relay
        # is a light only while its NAME carries a light word, so renaming
        # "Twigs Light Plug" to "Twigs Plug" moved it into `extras`, which
        # nothing renders: it vanished from the Living Room page and from its
        # All On / All Off, with only the sort list still naming it as a light.
        # A device the room's sortOrder lists under a section and the
        # classifier has dropped into `extras` goes back to that section.
        # From `extras` only, so it never moves a device out of a section it
        # is shown in. After `include`, which takes what it pins out of
        # `extras`, so a device pinned elsewhere is not shown twice. A hidden,
        # door, plug or fire device is stripped from every section by its own
        # step, so it cannot come back this way whatever the order.
        sort_order = cfg.get("sortOrder") or {}
        if isinstance(sort_order, dict):
            for section, ids in sort_order.items():
                if section not in self.ROOM_SECTIONS or section == "extras":
                    continue
                if not isinstance(ids, (list, tuple)):
                    continue
                stranded = [i for i in ids
                            if isinstance(i, int) and i in room_data["extras"]
                            and i not in room_data[section]]
                if stranded:
                    room_data[section].extend(stranded)
                    room_data["extras"] = [i for i in room_data["extras"]
                                           if i not in stranded]

        # (last) hide again (review 16-12-2026): hideDeviceIds ran first, but
        # tv, plugs, fire, switches and include were added after it, so a
        # hidden id listed there still showed its tile.
        if hide_ids:
            for k in ["tv", "plugs", "fire", "switches"] + list(self.ROOM_SECTIONS):
                if isinstance(room_data.get(k), list):
                    room_data[k] = [i for i in room_data[k] if i not in hide_ids]

    # --------------------------------------------------------
    # Weather card extras (Sunset + OWM forecast → weather.json)
    # --------------------------------------------------------

    _WEATHER_POLL_SECONDS = 60 * 60          # OWM call cadence (free-tier safe)
    _WEATHER_RETRY_SECONDS = (60, 120, 300, 900)     # after a fetch that failed; then hourly again (3.110.0)

    def _weather_setup(self):
        """(key, latitude, longitude) for the forecast. What is not set is ""
        for the key and None for the others."""
        def _f(v):
            try:
                return float(v) if str(v).strip() != "" else None
            except (TypeError, ValueError):
                return None
        # IndigoSecrets first, PluginConfig fallback — the plugin's own
        # documented credential policy, which this thread alone ignored.
        # A secrets value of 0.0 is the TEMPLATE placeholder, not a site in
        # the Gulf of Guinea (v2.95.1): it used to beat the PluginConfig
        # fields for anyone who kept IndigoSecrets_example.py's defaults.
        return (as_text(OWM_API_KEY) or str(self.pluginPrefs.get("owmApiKey") or "").strip(),
                _f(LATITUDE) or _f(self.pluginPrefs.get("siteLatitude")),
                _f(LONGITUDE) or _f(self.pluginPrefs.get("siteLongitude")))

    def _forecast_wanted(self):
        """Is weather.json ever written here? Without a key and a place it is
        not, and a page that asks for it all the same puts a line in Indigo's
        log each time."""
        key, lat, lon = self._weather_setup()
        return bool(key) and lat is not None and lon is not None

    def _start_weather_thread(self):
        """Spawn the hourly OWM fetch on its own thread. No-op if either the
        API key OR lat/long is missing — the rest of the Weather card still
        works (the Ecowitt-derived lines render unconditionally), and
        weather.json simply never appears."""
        self._owm_key, self._owm_lat, self._owm_lon = self._weather_setup()
        if not self._forecast_wanted():
            log("[Weather] Skipping — OWM key / latitude / longitude not set in "
                "IndigoSecrets or PluginConfig; Home's Weather card will use Ecowitt only.",
                level="INFO")
            return
        # The thread is handed ITS OWN stop Event (v3.25.0). It used to re-read
        # self._weather_stop on every loop, so a Configure save that swapped in
        # a new Event while a fetch was running left the old thread waiting on
        # the new one — two threads polling OpenWeatherMap until the restart.
        self._weather_thread = threading.Thread(
            target=self._weather_thread_main,
            args=(self._weather_stop,),
            name="dashboards-weather",
            daemon=True,
        )
        self._weather_thread.start()

    def _stop_weather_thread(self):
        if self._weather_stop:
            self._weather_stop.set()
        t = self._weather_thread
        if t and t.is_alive():
            # 1 s, not 3: the thread is a daemon and dies with the process; the
            # join only lets a fetch that is a moment from finishing land.
            t.join(timeout=1.0)

    def _weather_thread_main(self, stop=None):
        """Hit OWM once on entry then every _WEATHER_POLL_SECONDS until stop.
        The stop Event lets us wake up promptly on shutdown rather than
        sleeping out the full hour. `stop` is this thread's own Event, never
        re-read from self, so a replaced Event cannot adopt an old thread.

        A fetch that fails is tried again after 1, 2, 5 and 15 minutes, and
        only then hourly (3.110.0, F-197): the first one after a reboot can be
        too early for the network, and cost the whole hour. The log hears of it
        once when it starts to fail and once when it works again."""
        stop = stop or self._weather_stop
        failed = 0                               # in a row
        # First fetch is fast — get the page into a useful state on next refresh.
        while not stop.is_set():
            why = self._fetch_and_write_weather()
            if why and not failed:
                log(f"[Weather] The forecast could not be fetched: {why}. It is tried again in 1, 2, 5 and "
                    "15 minutes, then every hour.", level="WARNING")
            elif failed and not why:
                log("[Weather] The forecast is being fetched again.")
            failed = failed + 1 if why else 0
            waits = (*self._WEATHER_RETRY_SECONDS, self._WEATHER_POLL_SECONDS)     # the last one when none has failed
            if stop.wait(waits[min(failed, len(waits)) - 1]):
                return

    def _fetch_and_write_weather(self):
        """One OWM round-trip → weather.json in the public dir. Returns None
        when it is written, else why not, in a few words: the thread that asked
        says it, and no failure takes that thread down."""
        try:
            payload = self._build_weather_payload(self._fetch_owm_onecall())
            path = os.path.join(self._public_dashboards_dir(), "weather.json")
            self._write_atomic(path, json.dumps(payload, indent=2).encode("utf-8"))
            return None
        except Exception as exc:
            return str(exc) or type(exc).__name__

    def _fetch_owm_onecall(self):
        """OpenWeatherMap One Call API 3.0 — current weather + daily forecast
        + sunset/sunrise + UV in a single request. Uses the v3 endpoint
        (1000 calls/day free tier with "One Call by Call" subscription;
        Highsteads' OWM_API_KEY is already provisioned for it because
        EvoHomeControl uses the same endpoint). Returns the parsed dict, and
        raises on any HTTP/JSON failure (the caller logs)."""
        import urllib.request
        import urllib.parse
        params = {
            "lat":     str(self._owm_lat),
            "lon":     str(self._owm_lon),
            "exclude": "minutely,hourly,alerts",
            "appid":   self._owm_key,
            "units":   "metric",
        }
        url = "https://api.openweathermap.org/data/3.0/onecall?" + urllib.parse.urlencode(params)
        req = urllib.request.Request(url, headers={"User-Agent": f"Dashboards/{PLUGIN_VERSION}"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            data = json.loads(resp.read().decode("utf-8")) if resp.status == 200 else None
        if not data:
            raise ValueError(f"OpenWeatherMap sent nothing to read (HTTP {resp.status})")
        return data

    def _build_weather_payload(self, owm):
        """Pull the slim subset of the OWM response that the hub page needs.
        Keeps the JSON small — the page reads it with cache: no-store every
        render. Fields:
          sunrise/sunset   — today (unix epoch seconds, UTC; page formats to
                             local time using tz_offset).
          today_min/_max   — daily forecast high/low (°C).
          today_summary    — text description, e.g. "Clear Sky".
          today_icon       — OWM icon code (e.g. 01d) for emoji mapping.
          now_uvi          — current UV index (0–11+).
          now_conditions   — current weather description (may differ from
                             today_summary which is the daily aggregate).
          tz_offset        — seconds offset from UTC; used by page for
                             local-time formatting of sunrise/sunset.
        """
        today    = (owm.get("daily") or [{}])[0]
        current  = owm.get("current") or {}
        temp     = today.get("temp") or {}
        d_weather = (today.get("weather") or [{}])[0]
        c_weather = (current.get("weather") or [{}])[0]
        return {
            "_writeTs":       time.time(),
            "sunset":         today.get("sunset")  or current.get("sunset"),
            "sunrise":        today.get("sunrise") or current.get("sunrise"),
            "today_min":      temp.get("min"),
            "today_max":      temp.get("max"),
            "today_summary":  d_weather.get("description", "").title(),
            "today_icon":     d_weather.get("icon", ""),
            "now_uvi":        current.get("uvi"),
            "now_conditions": c_weather.get("description", "").title(),
            "now_icon":       c_weather.get("icon", ""),
            "tz_offset":      owm.get("timezone_offset"),
        }

    def runConcurrentThread(self):
        """Main background loop. Indigo calls this once after startup; we keep
        looping until self.stopThread is set during shutdown. self.sleep()
        raises self.StopThread on shutdown — catching it exits cleanly.

        Every task runs in its OWN isolation (v2.95.2). Until then the whole
        tick shared one try/except, so a builder that failed every time (one
        bad roomExtras value in rooms.json, say) threw before the tasks behind
        it and switched off the log watch, the night sweep and the drive
        lights together — with one WARNING and then silence. Now each task
        fails alone, says so once, and says so again when it recovers.
        Builds rooms.json on every cycle regardless of whether cameras are
        configured — the room template needs it even on cam-less installs."""
        failures = self.__dict__.setdefault("_step_failures", {})

        def step(name, fn):
            try:
                fn()
            except self.StopThread:
                raise
            except Exception as exc:            # noqa: BLE001 — one task, not the loop
                n = failures.get(name, 0) + 1
                failures[name] = n
                if n == 1:
                    log(f"[Poller] {name} failed (will keep retrying): {exc}", level="WARNING")
                else:
                    self.logger.debug(f"[Poller] {name} failed x{n}: {exc}")
                return False
            if failures.pop(name, None):
                log(f"[Poller] {name} recovered")
            return True

        cameras_on = self._cameras_can_stream()
        if cameras_on:
            idle_min = self._stills_idle_seconds() // 60
            idle_txt = (f"a check every {idle_min} min otherwise" if idle_min
                        else "no checks otherwise")
            self._activity(f"[Cameras] Poller started - {len(self.cameras)} camera(s), "
                           f"a still every {CAMERA_POLL_SECONDS:g}s while a page shows it, "
                           f"{idle_txt}")
        elif self.cameras:
            log("[Cameras] cameras are configured but no camera login is set "
                "(DAHUA_USER/DAHUA_PASS, or a login of its own in Configure) — "
                "snapshot poller idle", level="WARNING")
        else:
            self.logger.info("[Cameras] no cameras configured — camera features off")
        tick = CAMERA_POLL_SECONDS if cameras_on else 30.0
        last = {"link": 0.0, "presence": 0.0, "logwatch": 0.0, "fp300": 0.0, "sweep": 0.0,
                "reflectorbw": 0.0, "laundry": 0.0}
        try:
            # Seed immediately, isolated like everything else (these three used
            # to run bare, so one bad value killed the loop before it began).
            step("rooms.json", self._build_rooms_json)
            step("scenes", self._build_scenes_json)
            step("script ticker check", self._note_ticker)
            scripts_here = not getattr(self, "_scripts_elsewhere", False)
            if scripts_here:
                step("presence watch", self._run_presence_watch)
                last["presence"] = time.time()
            # One line for every optional script that is not installed
            # (v2.96.0). Five separate lines used to greet every fresh
            # install, two of them about one house's lighting automations.
            try:
                absent = [v[0] for v in self.COMPANION_SCRIPTS.values()
                          if not os.path.isfile(os.path.join(self._scripts_dir(), v[0]))]
                if absent and scripts_here:
                    self.logger.info(f"[Scripts] optional companion scripts not installed: "
                                     f"{', '.join(absent)} — the dashboards work without them; "
                                     f"see scripts/README.md in the repo if you want any")
            except Exception:
                pass
            due = time.monotonic()
            while True:
                t0, began = time.time(), time.monotonic()
                if cameras_on:
                    step("camera poll", self._poll_cameras_once)
                if t0 - last["link"] > 30.0:
                    step("rooms.json", self._build_rooms_json)          # folder moves/renames
                    step("scenes", self._build_scenes_json)             # action groups change rarely
                    step("setup-link sweep", self._cleanup_setup_links)
                    step("change-ledger prune", self._prune_change_ledger)
                    step("feature flags", self._refresh_feature_flags)   # an optional plugin came or went
                    step("script ticker check", self._note_ticker)       # who runs the companion scripts
                    step("first forecast", self._energy_tick)            # the day's, for Solar to go by
                    step("today's money", self._savings_tick)            # what it is held against
                    step("this computer", self._sample_this_mac)         # its small chart on Devices
                    if cameras_on:
                        step("go2rtc supervisor", self._supervise_go2rtc)   # restart a crashed go2rtc
                    last["link"] = t0
                if not getattr(self, "_scripts_elsewhere", False):
                    # Leaving `last` alone while Script Ticker runs them means
                    # that if it stops, every script is overdue and runs at once.
                    self._tick_companions(step, last, t0)
                # Only the stills need a timetable. With no cameras a pass is
                # every 30 s and the jobs above want MORE than 30 s gone by, so
                # one that came a hair early would leave them a whole minute.
                wait, due = next_wait(due if cameras_on else began, began, time.monotonic(), tick, CAMERA_PASS_CLOSEST_S)
                self.sleep(wait)
        except self.StopThread:
            self._activity("[Cameras] Poller stopped" if cameras_on else "[Poller] stopped")

    # --------------------------------------------------------
    # Lifecycle
    # --------------------------------------------------------

    def startup(self):
        self._cam_state    = {}                              # populated by poller
        # Hosts with a snapshot fetch in flight, so a slow camera is
        # never re-submitted and passes cannot pile up on it.
        self._cam_inflight = set()
        self._thumb_broken = False       # latched once Pillow is known missing
        self._thumb_last_log = 0.0       # throttles per-frame resize complaints
        self._cam_inflight_lock = threading.Lock()
        self._cam_pool     = None
        self._cam_pool_closed = False
        self._proxy_server = None
        self._go2rtc_proc  = None
        self._weather_stop = threading.Event()
        self._weather_thread = None
        # v2.70.0 liveness stamp — see the STAMP_* constants for why.
        self._stamp_stop       = threading.Event()
        self._stamp_lock       = threading.Lock()
        self._stamp_thread     = None
        self._boot_ts          = time.time()
        self._stamp_last_write = 0.0
        # v1.22.0 delta updates: ledger of device-change timestamps fed by
        # subscribeToChanges, served to the pages via the changedSince
        # endpoint so they refetch only what actually changed.
        self._dev_changes  = {}                              # dev id -> epoch
        self._dev_deleted  = {}                              # dev id -> epoch
        self._list_start()               # the copy of the list the pages are kept up to date from (device_list.py)
        # 3.74.0: when each window and door was opened (open_since.py). Read
        # here, before the stamp file is written again: its last time says
        # how long the plugin was away, and so whether the kept times can
        # still be believed.
        self._open_since = open_since.OpenSince()
        self._open_ids = set()
        self._open_trusted = False
        try:
            self._open_since.load(self._open_since_path())
            with open(self._stamp_path(), encoding="utf-8") as _f:
                _last = float(json.load(_f).get("ts") or 0)
            self._open_trusted = 0 <= (time.time() - _last) < open_since.TRUST_GAP_SECONDS
        except Exception:
            self._open_trusted = False
        indigo.devices.subscribeToChanges()
        # 3.47.0: the alert rules fire from the plugin, with no page open. The
        # recent firings are read back first, so a restart does not lose them;
        # _alert_reindex subscribes to variable changes if any rule needs them.
        try:
            self._load_alert_firings()
            self._load_alert_state()     # 3.78.0: before the index, which prunes it
            self._alert_reindex()
            self._start_alert_worker()
        except Exception as exc:
            log(f"[Alerts] the alert rules could not be started: {exc}", level="WARNING")
        self._sync_pages_to_public()
        # Camera stills live in a token-named folder under /public (the old
        # cam-<host>.jpg names were guessable and published in config.js).
        # Make the token if this install has none, then clear every still
        # outside its folder.
        try:
            self._ensure_stills_token()
            self._sweep_legacy_stills()
        except Exception as exc:
            log(f"[Cameras] could not set up the stills folder: {exc}", level="WARNING")
        # v2.71.0: presence data moved OUT of the anonymous /public namespace
        # (14 nights of bedroom occupancy were internet-readable over the
        # reflector). Sweep the old copy so every install heals on upgrade —
        # the .json extension is deliberately preserved by the page sync's
        # stale sweep, so it needs this explicit removal.
        try:
            _legacy = os.path.join(self._public_dashboards_dir(), "presence.json")
            if os.path.isfile(_legacy):
                os.remove(_legacy)
                self.logger.info("[Presence] removed the pre-v2.71.0 anonymous "
                                 "/public/dashboards/presence.json")
        except OSError as exc:
            self.logger.warning(f"[Presence] could not remove legacy presence.json: {exc}")
        self._remove_public_scenes()
        # v3.13.2: the page builder was retired in v2.9.0 and its server side is
        # gone now too. It used to publish an always-empty custom-pages.json (and
        # any saved <slug>.page.json) into /public on every start; take the
        # leftovers out so an anonymous file does not outlive the feature that
        # wrote it. Saved definitions in Preferences are left alone.
        try:
            _dst = self._public_dashboards_dir()
            _stale = [f for f in os.listdir(_dst)
                      if f == "custom-pages.json" or f.endswith(".page.json")]
            for _f in _stale:
                os.remove(os.path.join(_dst, _f))
                self.logger.info(f"[Pages] removed the retired page builder's "
                                 f"/public/dashboards/{_f}")
        except OSError as exc:
            self.logger.warning(f"[Pages] could not remove a retired builder file: {exc}")
        self._write_config_js()
        self._cleanup_setup_links(force_all=True)    # no links survive a restart
        self._start_proxy()
        self._start_go2rtc(settle=False)
        # v3.23.1: go2rtc's one-second exited-immediately check and the JS
        # mirror (which waits for it to bind) were the whole second start-up
        # spent. Nothing else here needs either — only the camera pages read the
        # two files, and the previous boot's copies stay in place meanwhile — so
        # both run on this thread and the plugin is ready a second sooner.
        threading.Thread(target=self._go2rtc_boot_bg,
                         name="dashboards-go2rtc-mirror", daemon=True).start()
        self._start_weather_thread()
        self._start_offpath_workers()
        self._start_stamp_thread()
        self.logger.info(self._startup_summary())
        # v3.12.0: tell any MCP server that reads provider manifests that this
        # plugin's tools are ready (it re-reads mcp-manifest.json on receipt).
        # A harmless no-op when nobody subscribes; guarded so it can never
        # affect startup.
        try:
            indigo.server.broadcastToSubscribers("mcp_tools_updated")
        except Exception:
            pass

    def stopConcurrentThread(self):
        # Before anything else: a door's relay that is being held on goes off
        # (3.110.0). By shutdown() the way to the server may be closed.
        self._stop_pulses()
        # Freeze the stamp at the FIRST sign of a stop — Indigo calls this
        # before it waits out runConcurrentThread and long before shutdown()'s
        # teardown, so gated pages go quiet while the host is still healthy.
        self._freeze_stamp()
        super().stopConcurrentThread()

    def shutdown(self):
        self._stop_pulses()           # nothing to do when the stop above ran
        self._freeze_stamp()          # idempotent belt-and-braces
        # The open times first: a small local write, done before anything
        # that can take time, so a restart keeps them (3.74.0).
        try:
            self._open_since.save(self._open_since_path())
        except Exception:
            pass
        try:
            self._keep_reports_at_stop()      # when each helper was last heard (3.120.0)
        except Exception:
            pass
        # Quiesce: stay alive while gated pages notice the sentinel and stop
        # polling — see STAMP_QUIESCE_SECONDS. Must run BEFORE any teardown.
        time.sleep(STAMP_QUIESCE_SECONDS)
        self._stop_stamp_thread()
        # The teardown is BUDGETED, not summed (v2.95.1). go2rtc goes first:
        # a snapshot worker blocked in requests.get() against it fails the
        # instant the loopback listener closes, instead of running out a 15 s
        # timeout (and a retry) while the host waits. The pool is then told
        # not to wait at all — its workers are daemon threads and
        # _write_atomic already guarantees a file is either the old one or the
        # new one — and the remaining joins are each a second or less. Indigo
        # gives a plugin ~20 s to quit politely; before this, one camera
        # offline at the moment of a restart could take teardown past it, the
        # host was force-killed, this function never finished, and go2rtc was
        # left orphaned for the next boot's port-conflict path to hunt.
        self._cam_pool_closed = True
        # Setup links carry the API key in an anonymous /public file, and the
        # Web Server plugin keeps serving it after this one stops. The 10-minute
        # expiry is only enforced by this plugin's loop, so a link made just
        # before a disable or uninstall stayed readable for good. One listing
        # and at most two unlinks — it fits the teardown budget.
        try:
            self._cleanup_setup_links(force_all=True)
        except Exception as exc:
            log(f"[SetupLink] could not remove setup links at shutdown: {exc}",
                level="WARNING")
        self._stop_go2rtc()
        self._stop_snapshot_pool()
        self._stop_proxy()
        # Sign the Synology session out (2 s at most), so it is not left idle.
        try:
            self._ss_logout()
        except Exception:
            pass
        self._stop_weather_thread()
        # Workers are daemon threads blocked on a queue, so this only has to
        # wake them; each join is capped at a second and the budget above
        # still holds.
        self._stop_offpath_workers()
        self._list_stop()
        # The alert worker waits a second at most, like the joins above.
        try:
            self._stop_alert_worker()
        except Exception:
            pass
        # Indigo logs its own "Stopped plugin" line, so this one only ever
        # doubled it up in the shared log.
        self._activity(f"{self.pluginDisplayName} stopped")

    # --------------------------------------------------------
    # Device-change ledger (v1.22.0) — feeds the changedSince endpoint
    # --------------------------------------------------------

    def deviceUpdated(self, orig_dev, new_dev):
        super().deviceUpdated(orig_dev, new_dev)
        if new_dev.pluginId == self.pluginId:   # ignore own device updates (loop guard)
            return
        self._dev_changes[new_dev.id] = time.time()
        self._list_note(new_dev)
        self._stamp_note_change()
        # 3.74.0: a window or door opening or closing. In memory only; the
        # sweep saves it. Never raises into Indigo's callback.
        try:
            if new_dev.id in self._open_ids:
                self._open_since.note(new_dev.id, getattr(orig_dev, "onState", None),
                                      getattr(new_dev, "onState", None), time.time())
        except Exception:
            pass
        # 3.47.0: the alert rules are judged here (alerts_mixin.py). In memory
        # only, and it never raises; the sending happens on its own thread.
        self._alert_device_changed(orig_dev, new_dev)

    def variableUpdated(self, orig_var, new_var):
        # Only delivered once the first variable rule subscribes (3.47.0).
        super().variableUpdated(orig_var, new_var)
        self._alert_variable_changed(orig_var, new_var)

    def deviceCreated(self, dev):
        super().deviceCreated(dev)
        self._dev_changes[dev.id] = time.time()
        self._list_note(dev)
        self._stamp_note_change()

    def deviceDeleted(self, dev):
        super().deviceDeleted(dev)
        self._dev_changes.pop(dev.id, None)
        self._dev_deleted[dev.id] = time.time()
        self._list_note(dev, deleted=True)
        self._stamp_note_change()

    # ── Liveness stamp (v2.70.0) — /public/dashboards/changed.stamp ─────────
    # Written every STAMP_PERIOD_SECONDS by a dedicated daemon thread, plus a
    # throttled leading-edge write from the ledger callbacks so a change never
    # waits the full period to surface. The lock + stop-event ordering below
    # guarantees a late "run" write can never clobber the "stopping" sentinel:
    # every writer takes the lock, and the run-writers re-check the stop event
    # INSIDE it, while _freeze_stamp sets the event before taking the lock.

    def _stamp_path(self):
        return os.path.join(self._public_dashboards_dir(), STAMP_FILENAME)

    def _ledger_hwm(self):
        """Highest change-ledger epoch, 0.0 when the ledger is empty. Not used
        by the client gate today, but in the schema so a future client can
        skip a changedSince call the stamp already answers."""
        hwm = 0.0
        for ts in list(self._dev_changes.values()):
            if ts > hwm:
                hwm = ts
        for ts in list(self._dev_deleted.values()):
            if ts > hwm:
                hwm = ts
        return hwm

    def _cameras_sig(self):
        """A short fingerprint of the running camera list (3.79.0): the same
        value goes into config.js (DASHBOARDS_CAMS) and the stamp, and an open
        page reloads when the two differ. Order and names count; an empty or
        unreadable list still gives a stable value."""
        try:
            pairs = [[str(c.get("host") or ""), str(c.get("name") or "")]
                     for c in (getattr(self, "cameras", None) or [])]
        except Exception:
            pairs = []
        raw = json.dumps(pairs, separators=(",", ":")).encode("utf-8")
        return hashlib.sha256(raw).hexdigest()[:12]

    @staticmethod
    def _kept_sig(cfg):
        """The same for what must stay on, for which thing is on which plug and
        for the watts that count as running (3.110.1, 3.113.0), and for what asks for
        the PIN (3.116.0): a page left
        open gave a freezer its switch until somebody loaded it again. Of the config.js last written, so an open page is
        told to load again only once there is something new to load."""
        raw = json.dumps([cfg.get("mustStayOn") or [], cfg.get("poweredBy") or {}, cfg.get("runsAbove") or {},
                          cfg.get("pinRequired") or [], cfg.get("pinActions") or []],
                         separators=(",", ":"), sort_keys=True).encode("utf-8")
        return hashlib.sha256(raw).hexdigest()[:12]

    def _write_stamp_locked(self, state):
        """Caller MUST hold self._stamp_lock."""
        # "build" (3.45.8): the running version, so an open page can tell it
        # is running older code than the server now serves and reload itself.
        # A Safari web app left open on the Mac mini ran 3.45.0 for hours
        # after 3.45.7 was installed.
        # "cams" (3.79.0): which camera list the server holds, so a page
        # loaded before a camera was removed reloads instead of asking for its
        # stills twice a second for ever (12-Dec-2026: 13,657 Web Server
        # warnings from one phone left open on the old list).
        # "rooms" (3.110.0): the "sig" of the rooms.json now on disk, so a page
        # reads that file again when a device joins or leaves a room. "" until
        # this start has built it.
        payload = {"v": 1, "boot": self._boot_ts, "ts": time.time(),
                   "hwm": self._ledger_hwm(), "state": state,
                   "build": str(getattr(self, "pluginVersion", "") or ""),
                   "cams": self._cameras_sig(),
                   "kept": str(getattr(self, "_kept_now", "") or ""),
                   "rooms": str(getattr(self, "_rooms_sig", "") or "")}
        self._write_atomic(self._stamp_path(), json.dumps(payload).encode("utf-8"))
        self._stamp_last_write = time.time()

    def _stamp_note_change(self):
        """Leading-edge stamp write from a ledger callback, ≥1 s apart. A stamp
        failure must never break device handling — swallow everything.

        With the stamp thread running, this only WAKES it (v3.27.0): device
        callbacks run on the same single thread as every /message/ handler,
        and a file write there can queue behind the disk while a long history
        query is reading — measured at up to a second. The inline write below
        is the fallback for when the thread is not running."""
        try:
            if self._stamp_stop.is_set():
                return
            wake = self.__dict__.get("_stamp_wake")
            th = getattr(self, "_stamp_thread", None)
            if wake is not None and th is not None and th.is_alive():
                wake.set()
                return
            if time.time() - self._stamp_last_write < STAMP_CHANGE_WRITE_GAP:
                return
            with self._stamp_lock:
                if not self._stamp_stop.is_set():
                    self._write_stamp_locked("run")
        except Exception:
            pass

    def _start_stamp_thread(self):
        self._stamp_wake = threading.Event()     # set by _stamp_note_change
        self._stamp_thread = threading.Thread(
            target=self._stamp_thread_main,
            name="dashboards-stamp",
            daemon=True,
        )
        self._stamp_thread.start()

    def _stamp_thread_main(self):
        while True:
            try:
                with self._stamp_lock:
                    if self._stamp_stop.is_set():
                        return
                    self._write_stamp_locked("run")
            except Exception:
                pass    # e.g. public dir briefly missing — try again next beat
            # The next beat, or sooner when a device changes (v3.27.0) — but
            # never closer than STAMP_CHANGE_WRITE_GAP to the last write.
            wake = self.__dict__.get("_stamp_wake")
            if wake is None:
                if self._stamp_stop.wait(STAMP_PERIOD_SECONDS):
                    return
                continue
            if wake.wait(STAMP_PERIOD_SECONDS):
                wake.clear()
            if self._stamp_stop.is_set():
                return
            gap = STAMP_CHANGE_WRITE_GAP - (time.time() - self._stamp_last_write)
            if gap > 0 and self._stamp_stop.wait(gap):
                return

    def _freeze_stamp(self):
        """Write the "stopping" sentinel and bar every further "run" write.
        Idempotent; called from stopConcurrentThread AND shutdown."""
        try:
            self._stamp_stop.set()
            wake = self.__dict__.get("_stamp_wake")
            if wake is not None:
                wake.set()               # a thread parked on it must see the stop
            with self._stamp_lock:
                self._write_stamp_locked("stopping")
        except Exception:
            pass

    def _stop_stamp_thread(self):
        self._stamp_stop.set()
        t = self._stamp_thread
        if t and t.is_alive():
            t.join(timeout=1.0)

    def handleChangedSince(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/changedSince/
        Body: {"since": <server epoch float>}  (Bearer-authenticated by IWS)
        With "v": 2 and "of", the page puts the changes in its list itself and
        is sent them in this reply (_changes_reply, device_list.py).
        Without, it returns the device IDs that changed/were deleted after
        `since`, plus the current server clock for the next poll, and tells
        the client to do a full refetch when `since` is missing/stale or the
        change set is large."""
        ask, _reply = self._request_body(action)
        if _reply:
            return _reply
        try:
            since = float(ask.get("since") or 0)
        except (TypeError, ValueError):
            return self._evo_reply({"ok": False, "error": "since must be a number"}, status=400)
        payload = self._changes_reply(since, ask)
        if self._note_reflector_use(action):
            payload["via"] = "reflector"       # the pages slow down on this even when the address lies
        return self._evo_reply(payload)

    # The ledger policy lives ONCE (v2.95.1). It used to be copied into the
    # guest route on :8177, so a change to one copy would have quietly given
    # the guest tablet a different idea of "stale" from the main pages.
    # For a page that reads each changed device by itself, which since 3.110.0
    # is an old browser, or any page while the copy cannot be vouched for.
    CHANGED_SINCE_STALE_S = 600      # older than this: the client refetches all
    CHANGED_SINCE_MAX_IDS = 120      # more than this: cheaper to refetch all. It was 40, which a
                                     # house of 226 devices passes in half a minute (F-190)

    REFLECTOR_WARN_S = 3600     # one line per device per hour, no more

    def _reflector_blocked(self):
        """True when the user has asked for the reflector to be refused.

        Off by default: plenty of installs have no other way in from outside,
        and silently breaking them would be worse than the bandwidth. CliveS
        turned it on here after Indigo Domotics wrote twice about this server's
        usage and Tailscale replaced the reflector for every away-from-home
        case (v3.1.0)."""
        prefs = getattr(self, "pluginPrefs", None) or {}
        return as_bool(prefs.get("reflectorBlock"), False)

    def _request_body(self, action, refuse_reflector=True, changes_state=False):
        """(payload, None) for a request to act on, or (None, reply) to send back.

        The one place for what every browser-facing handler does first (v3.25.0):
        refuse the reflector when the owner has asked for that, parse the body,
        and insist it is a JSON OBJECT. Half the handlers had drifted from this.
        Eleven never refused the reflector at all, although the docstring below
        said every handler did, and four read the body with .get() outside their
        try, so a JSON list raised AttributeError and IWS answered 500, which
        Log_Error_Watch then counted as a server fault.

        changes_state=True (3.46.0) also insists the request SAYS it is JSON
        (see _json_request_refusal): the handlers that change something —
        settings, heating, colour, a laundry deadline, the PIN check, a setup
        link — must not be reachable by a plain HTML form on another site.
        """
        if refuse_reflector:
            refused = self._refuse_reflector(action)
            if refused:
                return None, refused
        if changes_state:
            refused = self._json_request_refusal(action)
            if refused:
                return None, refused
        body = action.props.get("request_body") or ""
        try:
            payload = json.loads(body) if body else {}
        except Exception as exc:
            return None, self._evo_reply({"ok": False, "error": f"bad JSON: {exc}"}, status=400)
        if not isinstance(payload, dict):
            return None, self._evo_reply(
                {"ok": False, "error": "body must be a JSON object"}, status=400)
        return payload, None

    def _json_request_refusal(self, action):
        """A 415 reply when a state-changing request does not carry
        Content-Type: application/json, otherwise None (3.46.0).

        A page on any other website can make a browser POST a plain HTML form
        here, and a browser that has logged in to the Indigo web server sends
        its saved login with it. A form can only send three content types
        (form-urlencoded, multipart, text/plain); asking for application/json
        needs a script, and a script on another site cannot send it here
        without a CORS preflight the Indigo web server never grants. Every
        page already sends application/json (DashUI.message, dashboard.js,
        setup.html), so this costs them nothing.

        When the request carries no headers at all, there is nothing to judge:
        that is an Indigo web server that does not pass them to plugins, and
        refusing would break every page. It is allowed, and logged once."""
        props = getattr(action, "props", None) or {}
        try:
            raw = props.get("headers")
        except Exception:
            raw = None
        if raw is None:
            if not getattr(self, "_csrf_no_headers_logged", False):
                self._csrf_no_headers_logged = True
                log("[Security] the Indigo web server passed no request headers to the plugin, "
                    "so state-changing requests cannot be checked for Content-Type: "
                    "application/json", level="WARNING")
            return None
        try:
            hdrs = {str(k).lower(): str(v) for k, v in dict(raw).items()}
        except Exception:
            hdrs = {}
        ctype = hdrs.get("content-type", "").split(";", 1)[0].strip().lower()
        if ctype == "application/json":
            return None
        return self._evo_reply({"ok": False,
                                "error": "this request must be sent as application/json"},
                               status=415)

    def _refuse_reflector(self, action, always=False, what="The trip maps are"):
        """A 403 reply when this request came through the reflector and the
        user has asked for that to be refused — otherwise None (v3.1.0).

        Every browser-facing handler starts with this (through _request_body,
        or directly when it takes no body), so no dashboard data of any kind
        crosses the reflector: not devices, not history, not the Sigen feed.
        tests/test_reflector_guard.py holds every handler to it.
        `always` refuses it whatever the setting says: the trip maps (3.111.0)
        and the Devices page (3.120.0), which `what` names.
        The reply names the way in that does work, because a bare 403 on a
        phone tells the owner nothing about what to do next.
        """
        if not (always or self._reflector_blocked()):
            return None
        if not self._note_reflector_use(action):
            return None
        lan = (f"{self._lan_origin()}{INDEX_PATH}" if self._lan_origin()
               else self._dashboard_url())
        return self._evo_reply({
            "ok": False,
            "error": (f"{what} not sent over the Indigo reflector. Open this page at home or "
                      "over Tailscale." if always else
                      "the dashboards are not served over the Indigo reflector"),
            "reason": "reflector_blocked",
            "lanURL": lan,
        }, status=403)

    def _note_reflector_use(self, action):
        """True when this /message/ request arrived through the Indigo
        reflector, and WARN once an hour per device when it did (v2.96.1).

        Indigo Domotics wrote on 02-Sep-2026: the reflector was carrying "a
        lot of bandwidth". The address it saw was this house's own line — a
        device on the home wi-fi had been paired with the reflector address
        and every camera still it asked for went out to Indigo's servers and
        back. IWS logs nothing for /public files or authenticated calls, so
        nothing on the server could say which device. The request headers
        can: the reflector forwards the caller's address, and the browser
        names itself. The log line names both and gives the LAN address."""
        try:
            hdrs = dict(getattr(action, "props", {}).get("headers") or {})
            hdrs = {str(k).lower(): str(v) for k, v in hdrs.items()}
        except Exception:
            return False
        if not getattr(self, "_hdr_keys_logged", False):
            self._hdr_keys_logged = True
            self.logger.debug(f"[Reflector] first /message request headers: {sorted(hdrs)}")
        xff  = (hdrs.get("x-forwarded-for") or hdrs.get("x-real-ip") or "").split(",")[0].strip()
        host = (hdrs.get("host") or "").strip("[]").rsplit(":", 1)[0].lower()
        refl = getattr(self, "_reflector_host", None)
        if refl is None:
            try:
                url  = str(indigo.server.getReflectorURL() or "")
                refl = url.split("//", 1)[-1].split("/", 1)[0].rsplit(":", 1)[0].lower()
            except Exception:
                refl = ""
            self._reflector_host = refl
        via = (bool(refl) and host == refl) or (
            bool(xff) and not self._local_address(xff) and not self._local_host(host))
        if not via:
            return False
        ua   = hdrs.get("user-agent", "")[:120]
        key  = (xff, ua)
        now  = time.time()
        seen = getattr(self, "_reflector_seen", None)
        if seen is None:
            seen = self._reflector_seen = {}
        if now - seen.get(key, 0.0) >= self.REFLECTOR_WARN_S:
            seen[key] = now
            lan = (f"{self._lan_origin()}{INDEX_PATH}" if self._lan_origin()
                   else self._dashboard_url())
            self.logger.warning(
                f"[Reflector] The dashboards are being used through the Indigo reflector "
                f"from {xff or host} ({ua or 'unknown browser'}). If that device is at home, "
                f"open them on {lan} instead — every byte through the reflector is carried "
                f"by Indigo's own servers.")
        return True

    @staticmethod
    def _local_address(text):
        """True when `text` is an address that can only be this network or this
        Mac: private, loopback, link-local, or Tailscale's CGNAT range (review 24-09-2026).

        A reverse proxy on the LAN or `tailscale serve` adds X-Forwarded-For
        to every request, naming a HOME address; the reflector forwards the
        caller's PUBLIC one. So a forwarded local address is not the
        reflector. Text that is not an address at all stays evidence, as before.
        """
        import ipaddress
        try:
            addr = ipaddress.ip_address(str(text).strip().strip("[]"))
        except ValueError:
            return False
        if getattr(addr, "ipv4_mapped", None):
            addr = addr.ipv4_mapped
        return (addr.is_private or addr.is_loopback or addr.is_link_local
                or (addr.version == 4 and addr in ipaddress.ip_network("100.64.0.0/10")))

    @classmethod
    def _local_host(cls, host):
        """True when the browser addressed this Mac by a home name: a local
        address, a .local name or a Tailscale .ts.net name (review 24-09-2026)."""
        host = (host or "").strip().lower().rstrip(".")
        if not host:
            return False
        if host.endswith(".local") or host.endswith(".ts.net") or host == "localhost":
            return True
        return cls._local_address(host)

    def _changed_since_payload(self, since, now=None):
        """The changedSince reply for a client whose last poll was at `since`
        (server epoch). Full refetch when the client is new, stale, or the
        change set is large; else the changed + deleted ids since then."""
        now = time.time() if now is None else now
        # A cursor from before this plugin run asks about changes this run
        # never saw (the ledger starts empty at each start), so it gets a full
        # refetch too: the page used to have to notice the restart itself.
        if (since <= 0 or (now - since) > self.CHANGED_SINCE_STALE_S
                or since < float(getattr(self, "_boot_ts", 0) or 0)):
            return {"ok": True, "now": now, "full": True, "openSince": self._open_since_reply()}
        # list() snapshots guard against concurrent ledger writes mid-iteration.
        changed = [i for i, ts in list(self._dev_changes.items()) if ts > since]
        deleted = [i for i, ts in list(self._dev_deleted.items()) if ts > since]
        if len(changed) > self.CHANGED_SINCE_MAX_IDS:
            return {"ok": True, "now": now, "full": True, "openSince": self._open_since_reply()}
        return {"ok": True, "now": now, "changed": changed, "deleted": deleted,
                "openSince": self._open_since_reply()}

    # ── When each window and door was opened (3.74.0) ───────────────────────
    def _open_since_path(self):
        d = os.path.join(indigo.server.getInstallFolderPath(), "Preferences", "Plugins", self.pluginId)
        os.makedirs(d, exist_ok=True)
        return os.path.join(d, "open_since.json")

    def _open_since_reply(self):
        """{"<id>": epoch} for the pages. {} before the first look at the
        devices: a time kept from before a restart is not shown until it has
        been checked against what the sensor says now."""
        tracker = getattr(self, "_open_since", None)
        if tracker is None or not tracker.reconciled:
            return {}
        return tracker.reply()

    def _open_since_follow(self, rooms):
        """Follow the contact sensors the room pages list as windows and doors,
        and on the first call square the kept times with the real states.
        Called whenever the rooms map is built (every 30 s)."""
        tracker = getattr(self, "_open_since", None)
        if tracker is None:
            return
        ids = set()
        for room in (rooms or {}).values():
            for dev_id in (room.get("windows") or []):
                try:
                    ids.add(int(dev_id))
                except (TypeError, ValueError):
                    continue
        self._open_ids = ids
        if not tracker.reconciled:
            states = {}
            for dev_id in ids:
                try:
                    dev = indigo.devices[dev_id]
                    on = getattr(dev, "onState", None)
                    states[dev_id] = on if isinstance(on, bool) else None
                except Exception:
                    states[dev_id] = None
            tracker.reconcile(states, bool(getattr(self, "_open_trusted", False)))
        else:
            # A sensor taken off the room pages is forgotten.
            for dev_id in [i for i in tracker.since if i not in ids]:
                tracker.note(dev_id, True, False, time.time())
        try:
            tracker.save(self._open_since_path())
        except Exception as exc:
            self.logger.debug(f"[Open] open_since.json not saved: {exc}")

    def menuTestHistory(self, valuesDict=None, typeId=None):
        """Check the configured SQL Logger backend and report what it found.

        Dumps the full banner first so a forum post carries the environment and
        the test result in one paste — the convention for every diagnostic
        menu item.
        """
        self.showPluginInfo()
        self._pg_port_told = None          # asked by hand: whatever is wrong is said again
        try:
            hist = self._history()
        except Exception as exc:
            self.logger.error(f"History test FAILED — {exc}")
            return
        ok, detail = hist.check()
        if not ok:
            self.logger.error(f"History test FAILED ({hist.backend}) — {detail}")
            return
        self.logger.info(f"History test PASSED — {detail}")
        # Opening is not the same as being current (3.73.13).
        stale = hist.stale_note()
        if stale:
            self.logger.warning(f"  But {stale}.")
        try:
            with hist.connect() as conn:
                ids = hist.device_tables(conn)
                self.logger.info(f"  {len(ids)} device(s) have recorded history")
                dropped = shown = 0
                for dev_id in ids:
                    real = len(hist.columns(conn, dev_id))
                    allc = len(hist.columns(conn, dev_id, include_artefacts=True))
                    shown += real
                    dropped += (allc - real)
                self.logger.info(f"  {shown} real state column(s) offered for charting")
                if dropped:
                    self.logger.info(
                        f"  {dropped} SQL Logger artefact column(s) hidden — "
                        f"type-change leftovers the logger cannot remove itself")
        except Exception as exc:
            self.logger.warning(f"History test connected but could not enumerate: {exc}")

    def _setup_checks(self):
        """Every check Test Dashboards Setup performs, as (label, ok, detail,
        optional) tuples, in the order the menu prints them. The menu item logs
        them; the run_setup_check MCP tool (v3.12.0) returns them as data. One
        builder, so the two can never report different verdicts."""
        checks = []

        def chk(label, ok, detail="", optional=False):
            # optional=True: reported as SKIP at INFO and left out of the tally.
            # Five missing optional scripts used to print five red FAIL lines
            # on a brand-new, perfectly healthy install.
            checks.append((label, bool(ok), detail, optional))

        unread = bool(getattr(self, "_store_unreadable", "") or getattr(self, "_import_waits", False))
        chk("Config source", not unread, "the saved settings could not be read at the start, so every save is refused; "
            "the log names the file" if unread else "dashboards_config.json (the Settings page)")
        chk("Indigo API URL", self.api_url, self.api_url or "not set — pages need it")
        chk("API key", self.api_key,
            "present" if self.api_key else "missing — pages cannot authenticate")
        pub = self._public_dashboards_dir()
        chk("Public pages dir writable", os.path.isdir(pub) and os.access(pub, os.W_OK), pub)
        chk("config.js written", os.path.isfile(self._config_js_path()))
        try:
            fresh = (os.path.isfile(self._stamp_path())
                     and time.time() - os.path.getmtime(self._stamp_path()) < 10)
        except OSError:
            fresh = False
        chk("Liveness stamp beating", fresh,
            "" if fresh else "stale/missing — restart gating will not work")
        chk("Cameras configured", True, f"{len(self.cameras)} camera(s)")
        if self.cameras:
            proc, failing = getattr(self, "_go2rtc_proc", None), getattr(self, "_go2rtc_failing", False)
            chk("go2rtc running", proc is not None and proc.poll() is None and not failing,
                f"it keeps stopping; its own log is {self._go2rtc_log_path()}" if failing
                else getattr(self, "_go2rtc_bin", GO2RTC_BIN))
            chk("Camera credentials", self._cameras_can_stream(),
                self._camera_state())
            ff = shutil.which("ffmpeg") or next((c for c in ("/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg")
                                                 if os.path.exists(c)), None)
            chk("ffmpeg found", bool(ff), ff or "brew install ffmpeg — go2rtc needs it to transcode")
        # Rooms: the one thing a fresh install most often gets wrong, silently.
        try:
            names = list(self._room_folders())
            existing = {f.name for f in indigo.devices.folders}
            hit = [n for n in names if n in existing]
            chk("Room folders", bool(hit),
                f"{len(hit)} of {len(names)} configured folder names exist in Indigo"
                + ("" if hit else " — tick your room folders on the Settings page, under Rooms"))
        except Exception as exc:
            chk("Room folders", False, f"could not read device folders: {exc}")
        sem = self._sigen_available()
        chk("SigenEnergyManager", sem,
            "present — the Energy and Money pages are shown" if sem
            else "not installed — the Energy and Money pages and Home's energy cards are left out",
            optional=True)
        db, kind = self._history_db_path(), self._history_kind()
        pg, quiet = kind["backend"] == "postgresql", kind["quiet_days"]
        # A file that nothing writes to is a fault, and a PostgreSQL that nobody asked is no pass.
        chk("SQL Logger history", not pg and not quiet and os.path.isfile(db),
            "PostgreSQL, as chosen in Configure; not asked here, choose Test History Connection" if pg
            else f"{db}, nothing written for {quiet} day{'' if quiet == 1 else 's'}" if quiet
            else db if os.path.isfile(db)
            else ("not found — the History page, Home's check for anything unusual and the "
                  "Plugs and Meter history need the SQL Logger plugin"),
            optional=not quiet)
        runner, words = self._scripts_run_by()
        chk("Script Ticker", runner == "Script Ticker", words, optional=True)
        scripts_dir = self._scripts_dir()
        for name in (v[0] for v in self.COMPANION_SCRIPTS.values()):
            chk(name, os.path.isfile(os.path.join(scripts_dir, name)),
                "optional companion script — repo scripts/ folder", optional=True)
        return checks

    def menuTestSetup(self, valuesDict=None, typeId=None):
        """Menu: one PASS/FAIL sweep of everything a stuck install needs
        checked — the single log dump a support post wants. Banner first (the
        estate convention for diagnostic menus), through showPluginInfo so it
        carries the same extras as the other two (review 24-09-2026)."""
        self.showPluginInfo()
        checks = self._setup_checks()
        fails = counted = 0
        for label, ok, detail, optional in checks:
            if optional and not ok:
                line = f"[Setup] SKIP — {label}"
            else:
                counted += 1
                fails += 0 if ok else 1
                line = f"[Setup] {'PASS' if ok else 'FAIL'} — {label}"
            if detail:
                line += f" ({detail})"
            (self.logger.error if (not ok and not optional) else self.logger.info)(line)
        self.logger.info(f"[Setup] {counted - fails} of {counted} checks passed"
                         + (f", {len(checks) - counted} optional item(s) skipped" if len(checks) != counted else ""))
        return True

    def showPluginInfo(self, valuesDict=None, typeId=None):
        extras = [
            ("Dashboards URL:",    self._dashboard_url()),
            ("Indigo URL:",        self.api_url or "(unset)"),
            ("API key source:",    secrets_problem() or self._secrets_state()),
            ("Cameras:",           self._camera_state()),
            ("History backend:",   str((self.pluginPrefs or {}).get("historyBackend") or "sqlite")),
            ("Timestamps in Log:", "ON" if self.timestamp_enabled else "OFF"),
        ]
        if log_startup_banner:
            log_startup_banner(self.pluginId, self.pluginDisplayName, self.pluginVersion, extras=extras)
        else:
            indigo.server.log(f"{self.pluginDisplayName} v{self.pluginVersion}")
            for label, value in extras:
                indigo.server.log(f"  {label} {value}")

    def menuToggleTimestamps(self):
        self.timestamp_enabled = not self.timestamp_enabled
        self.pluginPrefs["timestampEnabled"] = self.timestamp_enabled
        # pluginPrefs only flush to disk on a CLEAN shutdown — without an
        # explicit save the toggle is lost on any crash or force-quit.
        try:
            self.savePluginPrefs()
        except Exception:
            pass
        if self._ts_filter:
            self._ts_filter.enabled = self.timestamp_enabled
        state = "ON" if self.timestamp_enabled else "OFF"
        indigo.server.log(f"[{self.pluginDisplayName}] Timestamps in Log -> {state}")

    # --------------------------------------------------------
    # Menu callbacks
    # --------------------------------------------------------

    def _dashboard_url(self):
        """The dashboard hub URL. The `?api-key=` form was removed in v2.38.0
        and the branch that built it went in v2.95.2 — the pages seed their
        key from the :8177 bootstrap or a setup link, never from a URL that
        ends up in browser history and server logs."""
        base = self.api_url or "http://localhost:8176"
        return f"{base}{INDEX_PATH}"

    def menuOpenDashboards(self, valuesDict=None, typeId=None):
        """Menu: open the dashboards hub in the default browser.

        Note: this opens the browser on the Indigo SERVER. If the Indigo
        client is running on a different Mac, the dashboard appears on the
        server's screen, not the client's. The URL (without api-key) is also
        logged so it can be clicked from the event log on any client.
        """
        # v2.38.0: open WITHOUT the key in the query string (it would land in
        # the server browser's history/logs). The server Mac is on the LAN, so
        # dashboards-auth.js seeds the key from :8177/bootstrap on first load
        # (or, if key auto-seed is disabled, the Connect form prompts once).
        url_log = self._dashboard_url()
        log(f"[Menu] Dashboards: {url_log}")
        try:
            import webbrowser
            opened = webbrowser.open(url_log, new=2)
            if not opened:
                log("[Menu] Could not auto-open browser — open the URL above manually",
                    level="WARNING")
        except Exception as exc:
            log(f"[Menu] Browser launch failed ({exc}) — open the URL above manually",
                level="WARNING")
        return True

    # -----------------------------------------------------------------------
    # EvoHome proxy — hidden HTTP endpoint for the heating dashboard
    # -----------------------------------------------------------------------

    _EVO_PLUGIN_ID      = "com.clives.indigoplugin.evohomecontrol"
    _EVO_ALLOWED_ACTIONS = frozenset({
        "startTimedBoost1h",
        "startTimedBoost2h",
        "cancelTimedBoost",
        "forceHeatingOn24h",
        "cancelForcedHeating",
        "showSummerStatus",
    })

    def handleEvoHomeAction(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/evoHomeAction/
        Body: {"action_id": "<actionId>"}
        Validates the action ID against an allowlist, then delegates to the
        EvoHome Heating Controller plugin via executeAction().
        """
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply
        action_id = str(payload.get("action_id") or "").strip()

        if action_id not in self._EVO_ALLOWED_ACTIONS:
            return self._evo_reply(
                {"ok": False, "error": f"unknown action: {action_id!r}",
                 "allowed": sorted(self._EVO_ALLOWED_ACTIONS)},
                status=400,
            )

        evo = indigo.server.getPlugin(self._EVO_PLUGIN_ID)
        # isRunning, not isEnabled (v2.95.2): an enabled-but-crashed plugin
        # reads enabled, and executeAction on a stopped host does not raise,
        # so a boost press logged 'triggered' and nothing happened.
        if not evo or not evo.isInstalled() or not evo.isRunning():
            return self._evo_reply(
                {"ok": False, "error": "EvoHome plugin not running"}, status=503
            )

        # Waits for EvoHomeControl's callback (the default), on purpose.
        # Reviewed 24-09-2026: every allow-listed callback is an in-process
        # helper with no network I/O, so the wait is milliseconds, and "ok"
        # is only claimed once the call has come back. Not waiting would save
        # that and lose the one thing the reply is for.
        try:
            evo.executeAction(action_id, waitUntilDone=True)
        except Exception as exc:
            self.logger.error(f"[EvoHome proxy] executeAction({action_id!r}) failed: {exc}")
            return self._evo_reply({"ok": False, "error": str(exc)}, status=500)

        self.logger.info(f"[EvoHome proxy] {action_id} triggered via dashboard")
        return self._evo_reply({"ok": True, "action": action_id})

    def _read_evo_timers(self):
        """Read only the persisted timer fields, off the shared dispatch thread.

        EvoHomeControl saves these atomically on start/cancel and restores them
        after restart. Do not infer a timer from a radiator's current setpoint.
        """
        folder = os.path.join(indigo.server.getInstallFolderPath(), "Preferences",
                              "Plugins", self._EVO_PLUGIN_ID)
        with open(os.path.join(folder, "plugin_state.json"), encoding="utf-8") as stream:
            saved = json.load(stream)
        now = time.time()

        def expiry(prefix):
            active = saved.get(prefix + "_active")
            if active not in (True, "True", "true"):
                return None
            value = datetime.fromisoformat(saved[prefix + "_expiry"])
            # Current EvoHomeControl writes offset-aware ISO timestamps. Refuse
            # older ambiguous wall times rather than inventing a DST countdown.
            if value.tzinfo is None:
                raise ValueError("Heating timer has no time zone")
            stamp = value.timestamp()
            return stamp if stamp > now else None

        boost = expiry("timed_boost")
        hours = saved.get("timed_boost_hours", 0)
        if boost and hours not in (1, 2):
            raise ValueError("Heating boost duration is unknown")
        timers = {"boostExpiry": boost, "boostHours": hours if boost else 0,
                  "boostRooms": self._evo_boost_rooms(saved, now) if boost else [],
                  "handHolds": self._evo_hand_holds(saved, now),
                  "summerExpiry": expiry("summer_force")}
        # How long it leaves a room alone after somebody has changed it by hand
        # (3.110.0): the radiator card says so before the press, and takes the
        # usual hour where an older controller saves nothing.
        minutes = saved.get("hand_hold_minutes")
        if isinstance(minutes, int) and not isinstance(minutes, bool) and 0 <= minutes <= 24 * 60:
            timers["handHoldMinutes"] = minutes
        weather = self._evo_weather_offset()
        if weather is not None:
            timers["weatherOffset"] = weather
        # Why each radiator is set as it is, and what the controller has coming (3.110.1).
        timers.update(heating_record.read(folder, now))
        return timers

    @staticmethod
    def _evo_weather_offset():
        """The degrees that the controller puts on every timetable for the weather
        (3.110.1): -1 or -2 when it is mild outside, more when snow is forecast. It
        writes them into this variable at every check. Without them a mild day had
        half the radiators "turned down" with no reason (a quarter of the time, by
        the variable's own history to 23-12-2026). None when there is no such figure."""
        try:
            degrees = float(str(indigo.variables["varTempOffset"].value).strip())
        except (KeyError, AttributeError, TypeError, ValueError):
            return None
        return degrees if -5 <= degrees <= 5 else None

    @staticmethod
    def _evo_hand_holds(saved, now):
        """Rooms the heating controller is leaving alone because somebody set them by
        hand, and until when (EvoHomeControl 1.29.0 and later; older versions save
        nothing and this is empty). "until" is seconds since the epoch, or None for a
        permanent setting made at the Evohome controller. A hold that has already run
        out, or an entry that is not as expected, is dropped rather than shown."""
        raw = saved.get("hand_holds")
        holds = []
        if not isinstance(raw, dict):
            return holds
        for key, entry in raw.items():
            if not isinstance(entry, dict):
                continue
            try:
                until = entry.get("until")
                if until is not None:
                    until = float(until)
                    if isinstance(entry.get("until"), bool) or until != until or until <= now:
                        continue
                holds.append({"id": int(key), "room": str(entry.get("room") or "")[:40],
                              "until": until})
            except (TypeError, ValueError):
                continue
        holds.sort(key=lambda h: h["room"])
        return holds

    @staticmethod
    def _evo_boost_rooms(saved, now=None):
        """What each boosted room was asked for at the last heating check, and why a
        room got less (EvoHomeControl 1.26.0 and later; older versions save nothing
        and this is empty). Only these named fields are passed on, each checked, so
        a malformed entry is dropped rather than shown. Whether the controller has
        confirmed it is the page's to judge, from the radiator's own setpoint.

        3.73.13: `at` (when that check ran, as epoch seconds, None if the entry
        gives no usable time) is passed on so the page can say how old the lines
        are, and a by-hand hold whose end has passed is sent as holdEnded with no
        `until`, where the page used to quote it as still running."""
        raw = saved.get("timed_boost_outcome")
        rooms = []
        if not isinstance(raw, dict):
            return rooms
        for key, entry in raw.items():
            if not isinstance(entry, dict):
                continue
            try:
                req = entry.get("requested")
                # byHand and until: EvoHomeControl 1.30.0 and later, for a room somebody
                # set by hand during the boost. Only a real True counts, and a hold end
                # that is not a number is "until it is changed" rather than a guess.
                until = entry.get("until")
                if isinstance(until, bool) or not isinstance(until, (int, float)) or until != until:
                    until = None
                ended = until is not None and now is not None and until <= now
                if ended:
                    until = None
                at = None
                try:
                    stamp = datetime.fromisoformat(str(entry.get("at")))
                    if stamp.tzinfo is not None:      # a wall time with no zone is not guessed at
                        at = stamp.timestamp()
                except (TypeError, ValueError):
                    at = None
                rooms.append({
                    "id":        int(key),
                    "room":      str(entry.get("room") or "")[:40],
                    "target":    float(entry["target"]),
                    "requested": None if req is None else float(req),
                    "held":      str(entry.get("held") or "")[:120],
                    "byHand":    entry.get("by_hand") is True,
                    "until":     None if until is None else float(until),
                    "holdEnded": bool(ended),
                    "at":        at,
                })
            except (KeyError, TypeError, ValueError):
                continue
        rooms.sort(key=lambda r: r["room"])
        return rooms

    def handleFloorPlan(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/floorPlan/  (3.81.0)
        The Floor plan page's drawing, read from the settings store and cleaned
        again, so a store edited by hand cannot reach the page unchecked. Behind
        the API key, not in /public: rooms.json is served to anyone who can
        reach the web server, and a house's layout should not be."""
        _, reply = self._request_body(action)
        if reply:
            return reply
        # A key the page does not know is left out here and the rest drawn
        # (3.106.1): one stray key used to hide the whole plan. A save still
        # refuses it by name.
        dropped = []
        plan, err = clean_floor_plan((getattr(self, "cfg_store", None) or {}).get("floorPlan"), dropped=dropped)
        if err:
            # Once per fault, not once a minute for every open page.
            if getattr(self, "_floor_plan_warned", "") != err:
                self._floor_plan_warned = err
                self.logger.warning(f"[Floor plan] the plan in the settings was not sent: {err}")
            return self._evo_reply({"ok": True, "plan": None, "error": err})
        note = ""
        if dropped:
            note = "left out " + ", ".join(dropped[:10]) + (" and more" if len(dropped) > 10 else "")
            if getattr(self, "_floor_plan_warned", "") != note:
                self.logger.warning(f"[Floor plan] the plan in the settings holds settings the page does not "
                                    f"know, so they were not drawn: {note[len('left out '):]}")
        self._floor_plan_warned = note
        return self._evo_reply({"ok": True, "plan": plan})

    def handleScenes(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/scenes/  (3.114.0)
        The Scenes page's list, from the copy that the 30 s tick keeps, so that
        no page's asking makes Indigo list its action groups."""
        _, reply = self._request_body(action)
        if reply:
            return reply
        copy = getattr(self, "_scenes_copy", None)
        if copy is None:
            return self._evo_reply({"ok": False, "pending": True,
                                    "error": "the scenes have not been read yet"}, status=503)
        return self._evo_reply(dict(copy, ok=True))

    def handleDeviceNames(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/deviceNames/  (3.100.0)
        The names offered by "Whose device is this?", from the settings store.
        Empty when none are set, or when the stored value is bad."""
        _, reply = self._request_body(action)
        if reply:
            return reply
        names, _err = clean_device_names((getattr(self, "cfg_store", None) or {}).get("deviceNames"))
        return self._evo_reply({"ok": True, "names": names})

    def handleAutomationLists(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/automationLists/  (3.102.0)
        Every variable, schedule and trigger, each schedule and trigger said
        in words (automation_lists.py), for the Automation page. Reads only;
        objects set not to show in remote clients are left out. A door-code
        trigger's name goes through _safe_automation_name, as on the System
        page, so a code kept in its label never reaches the browser (review
        16-12-2026)."""
        _, reply = self._request_body(action)
        if reply:
            return reply
        try:
            body = automation_lists.build_lists(indigo, name_of=self._safe_automation_name)
        except Exception as exc:
            self.logger.error(f"Automation page: the lists could not be built: {exc}")
            return self._evo_reply({"ok": False, "error": "the lists could not be built; the event log says why"})
        body["ok"] = True
        body["pin"] = bool(getattr(self, "control_pin", ""))
        return self._evo_reply(body)

    def handleEventLog(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/eventLog/  (3.117.0)
        Body: {} for the newest lines of today's log, {"day", "from"} for what is
        new since, {"day", "before"} for what is older, with {"words", "hide",
        "bad"} to choose (event_log.py). Reads only. Every line goes through
        _line_shown, so no door code or login reaches the browser."""
        asked, reply = self._request_body(action)
        if reply:
            return reply
        try:
            day  = datetime.now().date()
            path = house_diary.log_file(indigo.server.getInstallFolderPath(), day)
            body, self._event_log_count = event_log.reply(
                path, f"{day:%Y-%m-%d}", asked, lambda text, src: self._line_shown(text, "lock" in src.lower()),
                getattr(self, "_event_log_count", None))
            self._event_log_lost = False
        except Exception as exc:
            # Once, until it can be read again: the page asks every five seconds, and this goes into that same log.
            if not getattr(self, "_event_log_lost", False):
                self.logger.warning(f"Event log page: today's log could not be read: {exc}")
            self._event_log_lost = True
            return self._evo_reply({"ok": False, "error": "today's log could not be read"})
        return self._evo_reply(body)

    def handleAutomationControl(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/automationControl/  (3.103.0)
        Body: {"kind": "schedule"|"trigger", "id": <id>, "op": "run"|"on"|"off",
        "pin": "<control PIN>"}. Runs a schedule or trigger (its conditions still
        apply) or switches it on or off. When a control PIN is set it is checked
        HERE on every request, not only in the browser, so a page cannot skip it."""
        payload, reply = self._request_body(action, changes_state=True)
        if reply:
            return reply
        bad = self._pin_refusal(payload.get("pin"))
        if bad:
            return self._evo_reply(bad)
        kind = str(payload.get("kind") or "")
        op = str(payload.get("op") or "")
        try:
            body, line = automation_lists.control(indigo, kind, payload.get("id"), op,
                                                  name_of=self._safe_automation_name)
        except Exception as exc:
            what = automation_lists.OP_WORDS.get(op, "change")
            kind_words = automation_lists.KIND_WORDS.get(kind, "object")
            ident = automation_lists._whole_id(payload.get("id"))
            self.logger.error(f"[Automation] {self._sender_words(action)} could not {what} the "
                              f"{kind_words} {ident if ident is not None else '(no id)'}: {exc}")
            return self._evo_reply({"ok": False, "error": "Indigo refused it; the event log says why"})
        if line:
            # A switch Indigo did not make comes back with ok False and a line
            # of its own (review 16-12-2026): a warning, not silence.
            log(f"[Automation] {self._sender_words(action)} {line}",
                level="INFO" if body.get("ok") else "WARNING")
        return self._evo_reply(body)

    def _pin_refusal(self, pin):
        """None when the control PIN matches (or none is set), else the reply
        to send (3.103.0). The same check and half-second lockout as
        handleVerifyPin, which keeps its own reply shape."""
        want = str(getattr(self, "control_pin", "") or "")
        if not want:
            return None
        import hmac
        nowp = time.time()
        if nowp < getattr(self, "_pin_locked_until", 0):
            return {"ok": False, "pinBusy": True, "error": "Wait a moment and press again."}
        if hmac.compare_digest(str(pin or "").encode("utf-8"),
                               want.encode("utf-8")):
            return None
        self._pin_locked_until = nowp + 0.5
        self.logger.warning("[PIN] Incorrect control PIN entered")
        return {"ok": False, "pinWrong": True, "error": "That PIN is not right."}

    @staticmethod
    def _sender_words(action, page="the Automation page"):
        """Who asked, for a log line (3.103.0): the name in the page's
        X-Dashboards-Device header, where it sends one, and the page."""
        from urllib.parse import unquote
        try:
            hdrs = {str(k).lower(): str(v) for k, v in
                    dict((getattr(action, "props", None) or {}).get("headers") or {}).items()}
            name = unquote(hdrs.get("x-dashboards-device", "")).strip()
        except Exception:
            name = ""
        name = "".join(ch for ch in name if ch.isprintable())[:40]
        return f"From {name}, {page}" if name else page[:1].upper() + page[1:]

    def handleNightCheck(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/nightCheck/  (3.99.0)
        Which windows and doors, locks and garage doors the Night check page
        counts, from the settings store, with the store's revision for a save.
        setup is null when none has been chosen (the page then counts them
        all and says so) or when the stored value is bad (the error says why)."""
        _, reply = self._request_body(action)
        if reply:
            return reply
        setup, err = clean_night_check((getattr(self, "cfg_store", None) or {}).get("nightCheck"))
        body = {"ok": True, "setup": setup, "rev": self._config_rev()}
        if err:
            body["error"] = err
        return self._evo_reply(body)

    def handleSaveNightCheck(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/saveNightCheck/  (3.99.0)
        Body {"setup": {openings, locks, garages}, "rev"}. Saves that one
        setting and nothing else. The revision must be the store's, as for a
        Settings save, so a page opened before another save cannot write over
        it; a setup of null removes the choice."""
        payload, reply = self._request_body(action, changes_state=True)
        if reply:
            return reply
        if str(payload.get("rev", "<none>")) != self._config_rev():
            return self._evo_reply(
                {"ok": False, "stale": True,
                 "error": "the settings have changed since this page was opened, so nothing was "
                          "saved. Reload the page and choose again"}, status=409)
        setup, err = clean_night_check(payload.get("setup"))
        if err:
            return self._evo_reply({"ok": False, "error": err}, status=400)
        new = dict(getattr(self, "cfg_store", None) or {})
        if setup is None:
            new.pop("nightCheck", None)
        else:
            new["nightCheck"] = setup
        try:
            self.cfg_store = self._save_config_store(new)
        except Exception as exc:
            self.logger.error(f"[Night check] could not save the choice: {exc}")
            return self._evo_reply({"ok": False, "error": "the choice could not be saved; the event log says why"},
                                   status=500)
        return self._evo_reply({"ok": True, "setup": setup, "rev": self._config_rev()})

    def handleEvoHomeStatus(self, action, dev=None, callerWaitingForResult=True):
        """Read-only timer status. Never expose the rest of the saved state."""
        _, reply = self._request_body(action)
        if reply:
            return reply
        evo = indigo.server.getPlugin(self._EVO_PLUGIN_ID)
        if not evo or not evo.isInstalled() or not evo.isRunning():
            return self._evo_reply({"error": "Heating controller is not running"}, status=503)
        state, payload = self._offpath_get("evo-timers", self._read_evo_timers, 1, wait=0.1)
        if state == "fresh":
            return self._evo_reply({"ok": True, "serverNow": time.time(), **payload})
        if state == "pending":
            return self._evo_reply({"error": "Heating timer status is loading", "pending": True}, status=503)
        return self._evo_reply({"error": "Heating timer status is unavailable"}, status=502)

    @staticmethod
    def _evo_reply(obj, status=200):
        return {
            "status":  status,
            "headers": {
                "Content-Type":  "application/json; charset=utf-8",
                "Cache-Control": "no-store",
            },
            "content": json.dumps(obj),
        }

    # -----------------------------------------------------------------------
    # Sigenergy data proxy — reflector-reachable, login-gated access to the
    # SigenEnergyManager :8179 data API, so the energy/power-flow page works
    # away from home too (not just on the LAN). The browser hits IWS (reflector)
    # → this handler → localhost:8179, so the LAN-only :8179 port is never
    # exposed. Single source of the flow card lives in energy.html now.
    # -----------------------------------------------------------------------
    # How long a fetched reply counts as current. Unchanged from the v2.72.0
    # micro-cache: three pages poll `status` within a second of each other.
    SIGEN_FRESH_SECONDS = 2.5
    # What the WORKER allows the upstream. Still 12 s, and still for the reason
    # given in _sigen_fetch — the difference is who waits it out. The handler's
    # own cap is SIGEN_WAIT.
    SIGEN_UPSTREAM_TIMEOUT = 12

    _SIGEN_API_BASE      = "http://127.0.0.1:8179/api"
    _SIGEN_ALLOWED_PATHS = frozenset({
        "status", "history", "daily", "export-sync", "years", "calendar",
        # v2.84.0 — the VPP earnings ledger. Its own path rather than a
        # widening of `status`, because it carries the per-event list and the
        # status payload is polled every few seconds by three pages.
        "vpp",
        # v3.51.0 — each kind of day's half-hourly use (SigenEnergyManager
        # 5.122.0), for the Energy page's "Through the day" card. Its own path
        # for the same reason as `vpp`: it changes once a day.
        "day-patterns",
        # 3.80.0 — the plan ahead (SigenEnergyManager 5.152.0, forward_plan),
        # for the Battery plan page. Its own path: it changes every five minutes.
        "plan",
        # 3.113.0 — what Octopus has billed, for The whole bill. Read by
        # SigenEnergyManager once a day; an older one does not have it.
        "bills",
    })

    # ── Slow work, off the dispatch path (v3.18.0, generalised v3.19.0) ────
    # WHY THIS EXISTS. An Indigo /message/ handler runs on the shared dispatch
    # path — this file's own gate comment says such a call "can wedge the whole
    # IWS event loop for ~5 min" — so anything slow done inline is an outage of
    # the web server, not a slow tile, and whatever request happens to be in
    # flight comes back as a 500.
    #
    # Measured over September 2026: 130 of those 500s. "[SigenProxy] status
    # fetch failed: timed out" fell within ten seconds of one in 16 of its 58
    # occurrences — 324 times the background rate — with 16 of the 24 correlated
    # pairs landing in the SAME two-second bucket as the timeout being logged.
    # Then an audit of all 32 browser-reachable endpoints, TIMED rather than
    # eyeballed, found two more: timelineDay at 1707 ms and systemHealth at
    # 262 ms, worst of three calls each.
    #
    # v3.18.0 fixed the Sigen proxy with its own worker pool. v3.19.0 makes that
    # ONE pool any handler can use, because three copies of this machinery would
    # have rotted apart. A handler asks for a key; it gets a cached answer, or it
    # waits OFFPATH_WAIT at the very most and is told the work is pending.

    OFFPATH_WORKERS = 3
    # Lanes (review 24-09-2026): work that can hang on another plugin gets
    # workers of its own. A wedged SigenEnergyManager holds a Sigen fetch for
    # up to SIGEN_UPSTREAM_TIMEOUT, and status, daily and vpp are separate
    # keys, so on the one shared queue they could hold all three workers and
    # leave Timeline, System Health and the charts "Building..." until it
    # recovered. Two Sigen workers, so a slow status fetch still leaves one for
    # daily and vpp, as the shared pool did in the normal case.
    OFFPATH_LANES   = {"sigen": 2, "alerts": 1, "plugs": 1, "savings": 1, "recordings": 1, "trips": 1,
                       "machines": 1}
    # 3.47.0: a test alert waits on the Pushover plugin and Indigo's mail
    # server, either of which can hang, so it has a lane of its own too.
    # 3.69.0: the Plugs page's first build reads 30 days for every plug (about
    # a minute), so it has a lane of its own and holds no shared worker.
    # 3.71.0: the Money page reads months of half-hourly records and
    # Octopus's price list, so it has one too.
    # 3.111.0: the first reading of a long folder of trip maps opens every
    # words file, so Trips has one too.
    # The ONLY time a handler is allowed to wait. Long enough that a healthy
    # producer lands inside it (SigenEnergyManager answers in ~30 ms), short
    # enough that a sick one costs a page one poll instead of the house.
    OFFPATH_WAIT    = 0.75
    # How long a failure nobody was told of waits for the next ask. A page asks
    # again within a second or so; one opened later wants a new try.
    OFFPATH_UNHEARD = 2.5
    OFFPATH_CACHE_MAX = 64

    # A finished day cannot change, so it is held for the session; today's
    # is still being written to, so it is rebuilt every minute.
    TIMELINE_TODAY_TTL = 60
    TIMELINE_PAST_TTL  = 86400
    # Disk, RAM and the device census move slowly; half a minute is live
    # enough for a page somebody opens to look at them.
    SYSTEM_HEALTH_TTL  = 30

    # These two pages wait properly — they use DashUI.message, which polls a
    # pending reply and shows "Building this day…" — so their handlers need not
    # hold the dispatch path at all while a first build runs. Measured after
    # the move: with the default 0.75 s cap, timelineDay's worst call was
    # 779 ms, which is the CAP rather than the work, and still nearly a second
    # of everything else waiting. A page that can wait should be told to.
    #
    # sigenApi too (3.109.3). Its reply never said it was pending, so no page
    # waited for it: Cost opened on "Nothing to show yet" for half a minute
    # whenever the battery manager was slow, and Energy's six questions could
    # hold everybody else for 0.75 s each. It says so now, and the pages ask
    # again, so the handler need not wait either. Plugs, Air and Money the
    # same (PLUGS_WAIT, SAVINGS_WAIT). A healthy battery manager answers in 1
    # to 32 ms (each question six times, 23-Dec-2026), so its answers are asked
    # for anew each time, the ones that change once a day too: a kept copy
    # would save nothing, and be wrong just after midnight.
    SIGEN_WAIT         = 0.15
    TIMELINE_WAIT      = 0.15
    SYSTEM_HEALTH_WAIT = 0.15

    # A chart is a picture of a window that keeps moving, so half a minute of
    # age is invisible on every range the page offers — and on the 720 h chip
    # it turns a six-second wait into one, once.
    HISTORY_TTL        = 30
    HISTORY_WAIT       = 0.15
    GUEST_HISTORY_WAIT = 20.0      # the :8177 proxy's own thread may wait

    # Solar string hours (v3.25.0): the last history read that still ran on the
    # dispatch path. Today's chart moves as the day goes on; a past day's cannot.
    SOLAR_HOURS_TODAY_TTL = 120
    SOLAR_HOURS_WAIT      = 0.15

    # A laundry deadline replans at once (v3.25.0). The script used to be exec'd
    # on the dispatch path, and could run at the same moment as the loop's own
    # tick of it. The page polls for the new plan when the reply says pending.
    LAUNDRY_REPLAN_TTL  = 60
    LAUNDRY_REPLAN_WAIT = 0.75

    def _offpath(self):
        """Lazily built, so a handler can never race startup()."""
        st = getattr(self, "_offpath_store", None)
        if st is None:
            st = self._offpath_store = {
                "cache":   collections.OrderedDict(),   # key -> (produced_at, payload), oldest first
                "fail":    {},        # key -> [at, detail, whether anybody was told]
                "waiters": {},        # key -> Event, present only while queued
                "lock":    threading.Lock(),
                "queue":   queue.Queue(),
                "lanes":   {name: queue.Queue() for name in self.OFFPATH_LANES},
                "stop":    threading.Event(),
                "threads": [],
            }
        return st

    def _start_offpath_workers(self):
        st = self._offpath()
        plan = [(f"dashboards-offpath-{i}", st["queue"]) for i in range(self.OFFPATH_WORKERS)]
        for lane, count in self.OFFPATH_LANES.items():
            plan += [(f"dashboards-offpath-{lane}-{i}", st["lanes"][lane]) for i in range(count)]
        for name, q in plan:
            t = threading.Thread(target=self._offpath_worker_main, args=(st, q),
                                 name=name, daemon=True)
            st["threads"].append(t)
            t.start()

    def _stop_offpath_workers(self):
        st = getattr(self, "_offpath_store", None)
        if not st:
            return
        st["stop"].set()
        for q in [st["queue"]] + list(st.get("lanes", {}).values()):
            for _ in st["threads"]:
                q.put(None)            # a worker parked in get() needs waking
        # One second for ALL of them (review 26-11-2026): a second each added
        # up to eight, inside a shutdown Indigo gives about twenty.
        deadline = time.time() + 1.0
        for t in st["threads"]:
            t.join(timeout=max(0.0, deadline - time.time()))
        st["threads"] = []

    def _offpath_worker_main(self, st, q=None):
        q = st["queue"] if q is None else q
        while True:
            job = q.get()
            if job is None or st["stop"].is_set():
                return
            key, producer = job
            try:
                payload = producer()
            except Exception as exc:   # never let one bad job end a worker
                # A producer that has already reported its own failure marks
                # the exception, so one fault is one line, not two (v3.23.1).
                if getattr(exc, "_dash_logged", False):
                    self.logger.debug(f"[offpath] {key} failed: {exc}")
                else:
                    self.logger.warning(f"[offpath] {key} failed: {exc}")
                with st["lock"]:
                    st["fail"][key] = [time.time(), str(exc), False]
            else:
                with st["lock"]:
                    # Least-recently-used out, one at a time (v3.27.0). It used
                    # to clear EVERYTHING at the cap, which threw away timeline
                    # days meant to be held for a whole day.
                    st["cache"][key] = (time.time(), payload)
                    st["cache"].move_to_end(key)
                    while len(st["cache"]) > self.OFFPATH_CACHE_MAX:
                        st["cache"].popitem(last=False)
                    st["fail"].pop(key, None)
            finally:
                with st["lock"]:
                    ev = st["waiters"].pop(key, None)
                if ev is not None:
                    ev.set()

    def _offpath_get(self, key, producer, ttl, wait=None, lane=None, own_thread=False):
        """Return (state, payload): "fresh" | "failed" | "pending".

        `lane` names one of OFFPATH_LANES, whose workers serve only that lane.

        Only the ask that starts a run waits for it, and not while its lane is
        busy with another (3.109.4): requests are handled one at a time, so
        whoever asked for that one has given up waiting already. The page asks
        again, so a repeat is told "pending" at once. With a battery manager
        slow for five seconds, Energy's six questions asked over and over held
        every other request for 4.6 of them. `own_thread` is for a caller that
        holds nobody up. It waits for a run that somebody else started too.

        A run that fails between two asks has nobody there to hear it, so the
        next ask is told, once. Without that a page would wait on a run that
        fails, and on the next, and never learn why.

        Callers asking for the same key share one Event and produce ONE run of
        the producer — three pages polling the same thing within a second cost
        one round trip, not three.

        A stale entry is deliberately NOT returned as though it were current. A
        figure about now has to come from now, and every page here keeps its
        last render on a bad reply, so the tile holds its value and its clock
        stops. That is the truth; an old reading dressed as a new one is not.
        """
        st  = self._offpath()
        with st["lock"]:
            hit = st["cache"].get(key)
            if hit and time.time() - hit[0] < ttl:
                st["cache"].move_to_end(key)
                return "fresh", hit[1]
            ev    = st["waiters"].get(key)
            busy  = lane and any(getattr(w, "lane", None) == lane for w in st["waiters"].values())
            waits = own_thread or (ev is None and not busy)
            if ev is None:
                # A failure from an EARLIER run must not answer for this one
                # (v3.27.0): it used to be returned while the new run was still
                # pending, and was only ever cleared by a success.
                fail = st["fail"].pop(key, None)
                if fail and not fail[2] and time.time() - fail[0] < self.OFFPATH_UNHEARD:
                    return "failed", fail[1]
                ev = st["waiters"][key] = threading.Event()
                ev.lane = lane
                (st["lanes"][lane] if lane else st["queue"]).put((key, producer))
        if waits:
            ev.wait(self.OFFPATH_WAIT if wait is None else wait)

        with st["lock"]:
            hit  = st["cache"].get(key)
            fail = st["fail"].get(key)
            if fail:
                fail[2] = True
        if hit and time.time() - hit[0] < ttl:
            return "fresh", hit[1]
        if fail:
            return "failed", fail[1]
        return "pending", None

    def _offpath_forget(self, key):
        """Drop a key's cached result and failure, unless a run is in flight.
        For single-use keys that nothing will ask for again."""
        st = self._offpath()
        with st["lock"]:
            if key in st["waiters"]:
                return
            st["cache"].pop(key, None)
            st["fail"].pop(key, None)

    def _offpath_swr(self, key, producer, ttl, fail_ttl, placeholder, on_fail):
        """Stale-while-revalidate on the shared pool (v3.27.0). Never waits.

        For data that is expensive to build and slow to change — carbon
        intensity, home insights, mains offsets — where an answer from a few
        minutes ago beats making the page wait. A fresh entry is returned as
        is. A stale one is returned too, and ONE refresh is queued behind it.
        With nothing cached yet, `placeholder` says it is being built.

        A failure is remembered for `fail_ttl`, so a server without SQL Logger
        or a carbon API that is down is not re-asked on every poll; while it
        stands, a stale entry still wins, and with none `on_fail(detail)` says
        what went wrong. `ttl` may be a function of the payload, for sources
        that report their own failure in the reply rather than raising.

        These three each used to run a thread and a cache of their own beside
        this pool — three copies of the same idea, each with its own bugs."""
        st  = self._offpath()
        now = time.time()
        with st["lock"]:
            hit  = st["cache"].get(key)
            fail = st["fail"].get(key)
            if hit and now - hit[0] < (ttl(hit[1]) if callable(ttl) else ttl):
                st["cache"].move_to_end(key)
                return hit[1]
            recent_fail = bool(fail and now - fail[0] < fail_ttl)
            if not recent_fail and key not in st["waiters"]:
                st["waiters"][key] = threading.Event()
                st["fail"].pop(key, None)
                st["queue"].put((key, producer))
        if hit:
            return hit[1]
        if recent_fail:
            return on_fail(fail[1])
        return placeholder

    def _sigen_fetch(self, url, quiet=False):
        """One upstream round trip. Runs on an off-path worker, where blocking
        is harmless. Returns the body, or raises — the pool records the failure
        and tells every caller waiting on that key. `quiet`: the caller says it
        in the log itself, once, so a build that is tried again all day while
        the battery manager is silent is not a line at every try."""
        import urllib.request
        req = urllib.request.Request(
            url, headers={"User-Agent": f"Dashboards/{PLUGIN_VERSION}"})
        try:
            # 12 s, not 8 s: SigenEnergyManager serves /api/status from the same
            # process that runs its periodic EMS-control cycle, which pushes a
            # burst of serial modbus writes (set EMS mode + discharge/charge
            # limits, ~8-10 s in total). At 8 s the status fetch occasionally
            # timed out mid-cycle. (Diagnosed 18-Jul-2026 — the timeouts
            # correlated to the second with SEM's "Setting ESS max
            # discharge/charge limit".)
            with urllib.request.urlopen(
                    req, timeout=self.SIGEN_UPSTREAM_TIMEOUT) as resp:
                return resp.read().decode("utf-8")
        except Exception as exc:
            # A 404 from upstream is not a fault — it means this
            # SigenEnergyManager is older than the path being asked for, which
            # is the ordinary state of affairs between the two plugins being
            # upgraded. The page already degrades by hiding the card, so
            # warning about it once every poll would put an amber line in the
            # log for a system working exactly as designed.
            msg = f"[SigenProxy] {url.rsplit('/', 1)[-1]} fetch failed: {exc}"
            if getattr(exc, "code", None) == 404:
                self.logger.debug(msg + " — upstream plugin has no such path (optional)")
            else:
                (self.logger.debug if quiet else self.logger.warning)(msg)
            try:
                exc._dash_logged = True     # the off-path worker need not repeat it
            except Exception:
                pass
            raise

    def handleSigenApi(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/sigenApi/
        Body: {"path": "status"|..., "query": {"hours": 24}}
        Fetches the SigenEnergyManager :8179 data API (localhost) and returns
        its JSON. Path is allow-listed and the upstream host is fixed (no SSRF);
        only int hours/days/year query params are forwarded. Bearer-authed by
        IWS upstream.

        A page that adds "part", "fields", "back" or "have" gets that part, or
        what has changed, from energy_feed.py (F-045). Without them the reply
        is SigenEnergyManager's own, to the letter.
        """
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused
        if not self._sigen_available():
            # No SigenEnergyManager on this server (v3.13.0): say so at once
            # rather than dial a port nothing listens on — a fresh install
            # without it used to WARN on every hub poll, thirty seconds apart.
            return self._evo_reply({"error": "SigenEnergyManager is not installed",
                                    "reason": "sem_absent"}, status=503)
        import urllib.parse      # urlencode only — the fetching lives on a worker
        payload, _reply = self._request_body(action, refuse_reflector=False)
        if _reply:
            return _reply

        path = str(payload.get("path") or "status").strip().lower()
        if path not in self._SIGEN_ALLOWED_PATHS:
            return self._evo_reply({"error": f"unknown path: {path!r}"}, status=400)

        # Only forward the handful of numeric params the data API accepts.
        query = payload.get("query") or {}
        if not isinstance(query, dict):       # a number or true raised on "in": a bare IWS 500
            return self._evo_reply({"error": "query must be an object"}, status=400)
        qs = {}
        for k in ("hours", "days", "year"):
            if k in query:
                try:
                    qs[k] = int(query[k])
                # OverflowError: JSON's 1e999 and Infinity parse to inf, and
                # int(inf) raises it (review 24-09-2026) — an IWS 500, not a 400.
                except (TypeError, ValueError, OverflowError):
                    pass
        try:
            ask = read_ask(path, payload)
        except ValueError as exc:
            return self._evo_reply({"error": str(exc)}, status=400)
        if ask and ask.back:
            qs["days"] = ask.days
        url = f"{self._SIGEN_API_BASE}/{path}"
        if qs:
            url += "?" + urllib.parse.urlencode(qs)

        # No network I/O on the dispatch path (v3.18.0; on the shared pool
        # since v3.19.0). See the block above _offpath for what this replaced.
        key, make = (self._energy_source(path, url, ask) if ask
                     else (f"sigen:{url}", lambda: self._sigen_fetch(url)))
        state, payload = self._offpath_get(
            key, make, self.SIGEN_FRESH_SECONDS, wait=self.SIGEN_WAIT, lane="sigen")
        if state == "fresh":
            return {
                "status":  200,
                "headers": {"Content-Type":  "application/json; charset=utf-8",
                            "Cache-Control": "no-store"},
                "content": payload.answer(ask) if ask else payload,
            }
        if state == "failed" and ask and str(payload).startswith("HTTP Error 404"):
            return self._evo_reply(TOO_OLD, status=503)
        if state == "failed":
            return self._evo_reply(
                {"error": "Sigenergy data API unavailable", "detail": payload},
                status=502)
        return self._evo_reply(
            {"error": "Sigenergy data is still being fetched",
             "pending": True, "reason": "sigen_pending"},
            status=503)

    _SIGEN_PLUGIN_ID = "com.clives.indigoplugin.sigenergy-energy-manager"

    def _sigen_inverter(self):
        """The Sigenergy inverter device, or None (v3.27.0).

        ONE rule for every caller: a SigenEnergyManager device carrying both
        batterySoc and pvPowerWatts. There used to be four copies that
        disagreed: two walked every device in the house, one hardcoded the
        plugin id, and each looked for a different state."""
        try:
            for d in indigo.devices.iter(self._SIGEN_PLUGIN_ID):
                st = getattr(d, "states", {}) or {}
                if "batterySoc" in st and "pvPowerWatts" in st:
                    return d
        except Exception:
            return None
        return None

    # SigenEnergyManager polls every 5-120 s (its pollInterval menu), and any
    # state write refreshes lastSuccessfulComm, so five of its slowest polls
    # without one means nothing is maintaining the inverter's states.
    SIGEN_STATES_STALE_SECONDS = 600

    def _sigen_states_live(self, inv, now=None):
        """(True, "") when the inverter device's states are a current reading,
        else (False, why). ONE rule for every caller that reads them as "now"
        (review 24-09-2026): the Mains reference read them with no check at
        all, and carbon advice checked enabled and errorState but not whether
        SigenEnergyManager was running or how old they were. A device state is
        a last known value, and nothing writes a zero when its plugin stops.

        Fails OPEN where it cannot tell (the plugin id is hardcoded here, so
        an answer that cannot be had is not evidence of a fault)."""
        if inv is None:
            return False, "no inverter device"
        if not getattr(inv, "enabled", True):
            return False, "the inverter device is disabled"
        err = str(getattr(inv, "errorState", "") or "").strip()
        if err:
            return False, err
        try:
            plug = indigo.server.getPlugin(self._SIGEN_PLUGIN_ID)
            if plug is not None and not plug.isRunning():
                return False, "SigenEnergyManager is not running"
        except Exception:
            pass
        try:
            last = inv.lastSuccessfulComm
            age = ((now or datetime.now()) - last).total_seconds()
        except Exception:
            return True, ""
        if age > self.SIGEN_STATES_STALE_SECONDS:
            return False, f"no update from the inverter for {int(age // 60)} minutes"
        return True, ""


    # -----------------------------------------------------------------------
    # Activity feed + automation health — a curated "house diary" from the
    # event log (comings/goings, safety, system events), collapsed alerts, and
    # an automation panel (what fires next, what watches for problems, what's
    # switched off, who holds a door code). Powers the Diary on the Timeline
    # page and the automation list on System health. The event log is very
    # chatty (per-sensor motion spam), so house_diary.py picks the lines out
    # rather than the log being dumped raw. Bearer-authed by IWS upstream.
    # -----------------------------------------------------------------------
    _ACTIVITY_MAX_MSG = 220                     # a Pushover body is not a diary entry

    def handleActivityFeed(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/activityFeed/
        Body: {"date": "YYYY-MM-DD"} for the Diary of a day gone by (default: today);
        {"only": "automation"} for {ok, now, automation} alone, with no log read,
        which is all that Health asks for.
        Returns {alerts, diary, diaryDay, diarySince, diaryFrom, automation}.
        A row of the diary says what it counts for (`done`, see house_diary.py).
        Each section is defensive."""
        params, _reply = self._request_body(action)
        if _reply:
            return _reply
        if params.get("only") == "automation":
            return self._evo_reply({"ok": True, "now": time.time(), "automation": self._automation_or_error()})
        day, asked = datetime.now().date(), str(params.get("date") or "").strip()
        if asked:
            try:
                when = datetime.strptime(asked, "%Y-%m-%d").date()
            except ValueError:
                return self._evo_reply({"ok": False, "error": "date must be YYYY-MM-DD"}, status=400)
            if when > day:
                return self._evo_reply(
                    {"ok": False, "error": "that day has not started at the house yet"}, status=400)
            day = when
        out = {"ok": True, "now": time.time()}
        try:
            out["alerts"], out["diary"], about = self._activity_events(day)
            out.update(about)
            if asked and about["diarySince"] is None:
                return self._evo_reply({"ok": False, "error": "no log is kept for that day"}, status=400)
        except Exception as exc:
            self.logger.warning(f"[Activity] events section failed: {exc}")
            out["alerts"], out["diary"] = [], []
        out["automation"] = self._automation_or_error()
        return self._evo_reply(out)

    def _automation_or_error(self):
        """The automation part, or that it could not be read. An empty one was
        counted by the page as "0 schedules, 0 triggers"."""
        try:
            return self._activity_automation()
        except Exception as exc:
            self.logger.warning(f"[Activity] automation section failed: {exc}")
            return {"error": "the schedules could not be read"}

    # -----------------------------------------------------------------------
    # Hourly log-error watch feed. The judgement (what is new, what is still
    # unresolved, what is muted noise) belongs to Python Scripts/
    # Log_Error_Watch.py — this only serves the state file it writes, so the
    # page and the Pushover can never disagree about what is wrong.
    #
    # The file deliberately lives in Python Scripts/, NOT /public: that folder
    # is anonymous and reflector-reachable, and raw event-log text carries
    # hostnames, IPs and traceback fragments. This route is Bearer-authed by
    # IWS upstream, which is the whole reason for going through /message/.
    # -----------------------------------------------------------------------
    def handleLogErrors(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/logErrors/
        Returns {ok, feed:{generatedLocal, errors, warnings, rows[]}, lastRun}."""
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused
        out = {"ok": True, "now": time.time(), "feed": None, "lastRun": None}
        try:
            path = os.path.join(os.path.dirname(indigo.server.getInstallFolderPath()),
                                "Python Scripts", "log_error_watch_state.json")
            with open(path, encoding="utf-8") as fh:
                state = json.load(fh)
            out["feed"] = state.get("feed") or {}
            for row in (out["feed"].get("rows") or []):
                row["message"] = self._line_shown(row.get("message"), "lock" in str(row.get("source")).lower())
            out["lastRun"] = state.get("last_run")
            out["seededAt"] = state.get("seeded_at")
        except FileNotFoundError:
            # Not an error — the watch simply has not run yet.
            out["feed"] = {}
            out["note"] = "log error watch has not run yet"
        except Exception as exc:
            self.logger.warning(f"[LogWatch] feed read failed: {exc}")
            out["ok"] = False
            out["error"] = "feed unavailable"
        return self._evo_reply(out)

    def handlePresenceData(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/presenceData/
        Serves the presence timelines Presence_Watch.py writes to
        Python Scripts/presence_data.json. The file deliberately lives there,
        NOT in /public: that namespace is anonymous and reflector-reachable,
        and this payload is 14 nights of room occupancy and bedroom sleep
        timing. This route is Bearer-authed by IWS upstream (v2.71.0 — the
        same move logErrors made for raw log text in v2.48.0)."""
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused
        try:
            path = os.path.join(os.path.dirname(indigo.server.getInstallFolderPath()),
                                "Python Scripts", "presence_data.json")
            with open(path, encoding="utf-8") as fh:
                payload = json.load(fh)
            payload["ok"] = True
            # How old the file is (3.73.13), from its own stamp or, failing
            # that, the file's time. The page was showing a file the watch
            # stopped writing days ago as "Tonight", with a live now-line.
            try:
                built = float(payload.get("_writeTs"))
            except (TypeError, ValueError):
                built = os.path.getmtime(path)
            payload["ageSeconds"] = max(0, int(time.time() - built))
            return self._evo_reply(payload)
        except FileNotFoundError:
            # Not an error — the watch simply has not run (or is not installed).
            return self._evo_reply({"ok": False, "error": "presence data not built yet",
                                    "note": "Presence_Watch.py has not run on this install"})
        except Exception as exc:
            self.logger.warning(f"[Presence] data read failed: {exc}")
            return self._evo_reply({"ok": False, "error": "presence data unavailable"})

    def _activity_events(self, day=None):
        """(alerts, diary, about the diary). Alerts = the errors and warnings of
        the log's last 500 lines, collapsed by source+message with a repeat
        count. Diary = the notable lines of the whole of `day` (default: today):
        comings and goings, safety and restarts. About it: the day, and how far
        back the list goes. diarySince is the oldest line it was made from, and
        diaryFrom the same as the page says it, "" when that is the start of the
        day and nothing before it."""
        today = datetime.now().date()
        day   = day or today
        try:
            listed = list(indigo.server.getEventLogList(returnAsList=True, lineCount=500) or [])
        except Exception:
            listed = []
        rows, oldest, exact = self._diary_lines(day, listed if day == today else [])
        shown = lambda msg, lock: self._activity_clip(self._line_shown(msg, lock), self._ACTIVITY_MAX_MSG)
        diary, cut = house_diary.entries(rows, day, shown, self._diary_doors)
        since, clock = (diary[-1]["epoch"], diary[-1]["time"]) if cut else house_diary.at(oldest, day)
        exact = exact and not cut
        about = {"diaryDay": day.strftime("%Y-%m-%d"), "diarySince": since or None,
                 "diaryFrom": "" if exact else clock}
        return self._activity_alerts(listed, today), diary, about

    @staticmethod
    def _activity_clip(text, most):
        """No longer than `most`, and never cut in the middle of a word."""
        if len(text) <= most:
            return text
        room = text[:most - 2]
        return (room if text[most - 2].isspace() else room.rsplit(None, 1)[0]).rstrip() + " …"

    def _diary_lines(self, day, listed):
        """(rows, oldest, exact) for the Diary of a day: the day's own log file,
        with the lines of `listed` (Indigo's own last 500, for today) that fall
        outside it, such as those from before midnight. exact: this is the whole
        day and nothing more. Without the file it is those lines alone."""
        rows, oldest, newest, exact = [], None, None, False
        try:
            path = house_diary.log_file(indigo.server.getInstallFolderPath(), day)
            rows, oldest, newest, exact = house_diary.read_day(
                path, lambda src, msg: house_diary.kind(src, msg) is not None)
        except (OSError, TypeError) as exc:
            self.logger.debug(f"[Activity] no log file for {day}: {type(exc).__name__}")
        timed  = sorted((r for r in listed if hasattr(r.get("TimeStamp"), "timetuple")), key=lambda r: r["TimeStamp"])
        before = [r for r in timed if oldest is None or r["TimeStamp"] < oldest]
        after  = [r for r in timed if oldest is not None and r["TimeStamp"] > newest]
        if before:
            oldest, exact = before[0]["TimeStamp"], False
        return before + rows + after, oldest, exact

    def _diary_doors(self):
        """(owners, locks): whose word the Diary takes about a door. The names of
        the plugins that have a garage door (as the pages know one: a doorState,
        and garage in the type or the name), and every lock's name with its
        address. Kept for ten minutes."""
        kept = getattr(self, "_diary_doors_kept", None)
        if kept and time.time() - kept[0] < 600:
            return kept[1]
        try:
            garages, locks = set(), {}
            for dev in indigo.devices:
                if is_lock(dev):
                    locks[dev.name] = str(dev.address or "")
                elif is_garage_door(dev):
                    garages.add(dev.pluginId)
            names = {indigo.server.getPlugin(pid).pluginDisplayName for pid in garages}
            found = ({n for n in names if n}, locks)
        except Exception as exc:
            self.logger.debug(f"[Activity] the doors could not be listed: {exc}")
            return kept[1] if kept else (set(), {})
        self._diary_doors_kept = (time.time(), found)
        return found

    def _activity_alerts(self, rows, today):
        """Errors and warnings, collapsed so 50 identical lines read as one.
        Digits are normalised in the KEY (not the display) so variants of the
        same fault merge too: "read error regs 30220-30223" and "regs
        30216-30219" become one row with a count."""
        alerts = {}
        for r in rows:
            line = house_diary.said(r, today)
            if not line or line.level not in ("error", "warn"):
                continue
            key = line.src + "|" + re.sub(r"\d+", "#", line.msg)[:80]
            a = alerts.get(key)
            if a is None:
                shown = self._line_shown(line.msg, "lock" in line.src.lower())
                alerts[key] = {"src": line.src, "message": self._activity_clip(shown, 158), "level": line.level,
                               "count": 1, "last": line.clock, "_ep": line.epoch}
            else:
                a["count"] += 1
                if line.epoch >= a["_ep"]:
                    a["last"], a["_ep"] = line.clock, line.epoch
        alert_list = sorted(alerts.values(), key=lambda a: -a["_ep"])[:15]
        for a in alert_list:
            a.pop("_ep", None)
        return alert_list

    @staticmethod
    def _parse_lock_code_trigger(name):
        """Parse a 'Lock <person> Front Door Unlock Code (<slot>) <label>'
        trigger name into {person, slot, label}, or None if it doesn't match.
        PIN digits are NEVER surfaced to the browser: any run of 3+ digits in
        the free-text label is scrubbed (a wholly-numeric label OR an embedded
        number like 'code 4471' — the whole label needn't be numeric)."""
        m = re.match(r"Lock (.+?) Front Door Unlock Code \((\d+)\)\s*(.*)$", name or "")
        if not m:
            return None
        lbl = m.group(3).strip()
        # Three or more digits ANYWHERE in the label ('19 81', '4-4-7-1') is
        # a PIN reminder; the roster only needs person + slot, so drop it.
        if sum(c.isdigit() for c in lbl) >= 3:
            lbl = ""
        return {"person": m.group(1).strip(), "slot": int(m.group(2)), "label": lbl}

    # A door code told in words, whoever wrote the line; not a date, nor "250
    # of 250". "with code 4471" is one only beside an alarm or a door, and
    # "closed with code 1006" is a fault's own number even there.
    _CODE_SAID = re.compile(
        r"\b((?:pins?|pass ?codes?|(?:user|lock|door|unlock|access|entry|alarm|security|master|keypad)"
        r"[ _-]?codes?)\b\D{0,12}(?:\(\d{1,3}\)\D{0,3})?)(?!\d{4}-\d\d-\d\d|\d+ of \d)\d(?:[ -]?\d){2,}", re.I)
    _CODE_USED = re.compile(
        r"((?:\b(\w+)\W+)?\b(?:with|using|by|entered) (?:the )?code\D{0,3})\d(?:[ -]?\d){2,}", re.I)
    _FAULT_SAID = re.compile(r"clos|fail|exit|stop|end|answer|return|reject|error|quit|crash|died|finish|abort|terminat",
                             re.I)
    _DOOR_LINE = re.compile(r"\b(?:alarm|(?:dis)?arm(?:ed|ing)?|keypad|(?:un|dead)?lock(?:ed|ing)?|deadbolt|door)\b",
                            re.I)

    _SLOT_LABEL = re.compile(r"(\bUnlock Code \(\d+\))([^\n]*)", re.I)

    @classmethod
    def _line_shown(cls, msg, lock=False):
        """A line of the event log as a page may show it: no login in an
        address, and no door code. `lock` is for a lock's own line."""
        text = cls._CODE_SAID.sub(r"\1****", no_logins(str(msg or "")))
        # A door-code trigger's name can hold a code after the slot (see _safe_automation_name).
        text = cls._SLOT_LABEL.sub(lambda m: m.group(1) + re.sub(r"\d(?:[\d -]*\d){2,}|\d{3,}|\d+(?: \d+)+", "****", m.group(2)), text)
        if cls._DOOR_LINE.search(text):
            text = cls._CODE_USED.sub(
                lambda m: m.group(0) if cls._FAULT_SAID.match(m.group(2) or "") else m.group(1) + "****", text)
        return cls._scrub_codes(text) if lock else text

    @staticmethod
    def _scrub_codes(msg):
        """A lock's log line with any door code masked. Four or more digits
        in a row are masked anywhere, one by one ("4-4-7-1") as well; beside
        the word PIN or code, three or more are. Node and user numbers
        ("Node: 44", "user 3") are left."""
        text = str(msg or "")
        text = re.sub(r"\d{4,}|(?<!\d)\d(?:[ -]\d){3,}(?!\d)", "****", text)
        if re.search(r"\b(pin|code)s?\b", text, re.I):
            text = re.sub(r"\d{3,}", "***", text)
        return text

    @classmethod
    def _safe_automation_name(cls, name):
        """A trigger's name as the browser may see it. A door-code trigger
        ("Lock <person> Front Door Unlock Code (<slot>) <label>") is rebuilt
        from its parsed parts, so a code kept in the label is dropped here as
        it is in the roster. The switched-off list used to send the raw name."""
        info = cls._parse_lock_code_trigger(name)
        if not info:
            return name
        label = f" {info['label']}" if info["label"] else ""
        return f"Lock {info['person']} Front Door Unlock Code ({info['slot']}){label}"

    def _activity_automation(self):
        """Schedules due next, the error-watch triggers, what's switched off,
        and the per-person door-code roster (parsed from trigger names)."""
        now_epoch = time.time()
        next_up, disabled = [], []
        sched_total = sched_off = 0
        for s in indigo.schedules:
            # What Automation lists, and no more: not Indigo's own, nor what is set not to show.
            if automation_lists._indigo_own(s) or not getattr(s, "remoteDisplay", True):
                continue
            sched_total += 1
            if not s.enabled:
                sched_off += 1
                disabled.append({"name": s.name, "kind": "schedule"})
                continue
            try:
                ne = s.nextExecution
                if ne and ne.year > 2000:          # skip the 0001 "not armed" sentinel
                    ep = time.mktime(ne.timetuple())
                    if ep < now_epoch - 120:       # its time went by: it has run, or it will not
                        continue
                    next_up.append({"name": s.name, "epoch": ep,
                                    "when": ne.strftime("%a %H:%M"),
                                    "in_min": round((ep - now_epoch) / 60.0)})
            except Exception:
                pass
        next_up = sorted(next_up, key=lambda x: x["epoch"])[:8]

        watchers, codes = [], []
        trig_total = trig_off = 0
        for t in indigo.triggers:
            if not getattr(t, "remoteDisplay", True):
                continue
            trig_total += 1
            if not t.enabled:
                trig_off += 1
                disabled.append({"name": self._safe_automation_name(t.name), "kind": "trigger"})
                continue
            if (getattr(t, "pluginTypeId", "") or "") == "eventLogError":
                watchers.append({"name": t.name})
            info = self._parse_lock_code_trigger(t.name)
            if info:
                codes.append(info)
        codes.sort(key=lambda c: c["slot"])
        return {
            "next":     next_up,
            "watchers": watchers,
            "disabled": disabled,
            "codes":    codes,
            "counts": {"schedules": sched_total, "schedules_off": sched_off,
                       "triggers": trig_total, "triggers_off": trig_off},
        }

    def _apply_log_level(self, value):
        """Point the logLevel pref at the EVENT-LOG handler, not at the logger.

        Indigo hands every plugin two handlers and plugin_base.py says plainly
        why: the logger sits at THREADDEBUG "so everything gets to each
        handler - the handlers can then filter messages at the levels they
        want". indigo_log_handler echoes to the shared Indigo event log and
        starts at Info; plugin_file_handler writes this plugin's own file and
        takes everything.

        Setting the level on the LOGGER, which is what this did until now,
        gates before BOTH handlers. At the default logLevel of Info that threw
        every Debug record away before the file handler ever saw it - measured
        06-09-2026, the live plugin.log held 5 Info and 3 Warning lines and no
        Debug line at all. That is harmless while nothing logs at Debug, and
        the moment the routine narration moved there it would have DESTROYED
        it rather than redirecting it to this plugin's own log. Guarded
        coerce: a blank or non-numeric field falls back to Info.

        This pref therefore decides how much of the ROUTINE traffic reaches the
        shared event log, and it is a second switch on the narration alongside
        the logActivityToEventLog checkbox: at Debug the _activity() lines
        reach the event log whether that box is ticked or not, and at Warning
        they do not reach it even when it is. Both field helps say so.

        Faults are outside its remit, which is why the floor is capped at
        WARNING. Picking "Error" would otherwise have set indigo_log_handler
        to 40 and silently dropped all 28 self.logger.warning() lines out of
        the event log - and Log_Error_Watch.py reads the event log and nothing
        else, so that setting would have blinded the estate's only watcher to
        every warning this plugin raises. (The 56 faults raised through the
        module log() helper were never at risk: indigo.server.log bypasses the
        handlers entirely.) The cap makes "Error" behave as "Warning", which is
        a smaller cost than a fault nobody sees.
        """
        try:
            # int() alone: blank, None and junk all raise and land on the
            # fallback below, so an "is it blank" test in front of it would be
            # a guard that can never be the one that speaks.
            lvl = int(value)
        except (ValueError, TypeError):
            lvl = 20
        handler = getattr(self, "indigo_log_handler", None)
        if handler is not None:
            handler.setLevel(min(lvl, logging.WARNING))
        # Leave the logger itself wide open, so this plugin's own file keeps
        # receiving everything whatever the user picks for the event log.
        file_handler = getattr(self, "plugin_file_handler", None)
        self.logger.setLevel(getattr(file_handler, "level", None) or logging.DEBUG)

    def _activity(self, message):
        """Routine narration: per-restart plumbing, per-file writes, thread
        start and stop. Info when the user has asked for it, otherwise Debug.
        Both reach this plugin's own log file; which of them ALSO reaches the
        shared Indigo event log is the Log Level pref's business, so at Debug
        even the quiet form gets through and at Warning even the loud form does
        not. Never call this for a fault - see the logActivityToEventLog note
        in __init__ for why.

        getattr() rather than self.log_activity so a half-built instance (a
        test's bare plugin, or a failure part-way through __init__) still logs
        rather than raising inside a logging call.
        """
        if getattr(self, "log_activity", False):
            self.logger.info(message)
        else:
            self.logger.debug(message)

    def _startup_summary(self):
        """The ONE event-log line startup is worth. Indigo already logs
        "Starting plugin" and "Started plugin" either side of it, so this only
        has to say what the plugin ended up running - which is exactly what
        the nine demoted start-up lines used to convey between them."""
        bits = []
        if self.cameras and self._cameras_can_stream():
            bits.append(f"{len(self.cameras)} camera{'' if len(self.cameras) == 1 else 's'}")
        elif self.cameras:
            bits.append(f"{len(self.cameras)} camera(s) configured but no credentials")
        else:
            bits.append("no cameras")
        if getattr(self, "_proxy_server", None) is not None:
            bits.append(f"camera proxy on :{PROXY_PORT}")
        if getattr(self, "_go2rtc_proc", None) is not None:
            bits.append("go2rtc running")
        # 3.47.0: the alert rules the plugin now watches with no page open.
        try:
            n = len(self._alert_rules())
            if n:
                bits.append(f"{n} alert rule{'' if n == 1 else 's'}"
                            + ("" if self._alerts_active() else " (switched off)"))
        except Exception:
            pass
        return f"{self.pluginDisplayName} started - {', '.join(bits)}"

    def _note_bootstrap_seed(self, client_ip):
        """True the FIRST time this plugin run hands the API key to `client_ip`.

        A repeat seed to a browser that already has it is routine; a seed to an
        address never seen before is worth a line in the shared log, because it
        is the only record that a new device on the LAN was given the key. The
        latch is per plugin run, so a restart re-announces every device once.
        """
        seen = self.__dict__.setdefault("_bootstrap_seen", set())
        if client_ip in seen:
            return False
        seen.add(client_ip)
        return True

    # True when IndigoSecrets.py could not be read as the plugin started, so
    # what is read once, at the start, has gone without it.
    _no_secrets_at_start = False

    def _resolve_credentials(self, prefs, secrets_mod=None):
        """One home for the credential resolution __init__ performs:
        IndigoSecrets first, PluginConfig fallback. `secrets_mod` is the
        (possibly freshly reloaded) IndigoSecrets module, or None for a
        GUI-only install — the prefs fallback then carries everything."""
        wrong = []

        def raw(name):
            try:
                return getattr(secrets_mod, name, "") or ""
            except Exception:                   # code in the file that fails when it is asked
                return None

        def g(name):
            value = raw(name)
            if value is None or value and not as_text(value):
                wrong.append(name)              # a comma after the quotes makes it a list
            return as_text(value)

        p = lambda n: str(prefs.get(n, "") or "")
        self.api_url  = (g("INDIGO_URL") or p("indigoUrl")).strip() or "http://127.0.0.1:8176"
        # The pages are given this address in a file that needs no key, and no
        # request the plugin makes could use a login, a "?" or a "#" in it.
        scheme = "" if "://" in self.api_url else "http://"
        bare = re.split(r"[?#]", no_logins(scheme + self.api_url))[0][len(scheme):]
        if bare != self.api_url:
            self.api_url = bare
            log("[Config] The address of the Indigo server holds more than an address: a user name and a "
                "password, or something after a \"?\" or a \"#\". The pages are given it, so only the "
                "address itself is used. Put it right in INDIGO_URL in IndigoSecrets.py, or in Plugins > "
                "Dashboards > Configure.", level="WARNING")
        self.api_key  = (g("INDIGO_API_KEY") or g("CLAUDEBRIDGE_BEARER_TOKEN")
                         or p("indigoApiKey")).strip()
        self.cam_user = (g("DAHUA_USER") or p("dahuaUser")).strip()
        self.cam_pass = (g("DAHUA_PASS") or p("dahuaPass")).strip()
        # A login per camera, for cameras whose login is not the shared one
        # (3.52.0). Never logged: the problem text names no value.
        self.cam_logins, problem = parse_camera_logins(
            raw("CAMERA_LOGINS") or p("cameraLogins"))
        if problem:
            log(f"[Cameras] {problem}. Check Camera logins in Plugins > Dashboards > "
                f"Configure (or CAMERA_LOGINS in IndigoSecrets.py).", level="WARNING")
        # Alert delivery (3.47.0). The Pushover USER key, as Log_Error_Watch.py
        # reads it, with a Configure field for installs without IndigoSecrets;
        # and the estate-wide fallback address for alert email, which the
        # Alerts page's own default overrides. Neither is ever logged.
        self.pushover_user = str(g("PUSHOVER_USER_TOKEN") or p("pushoverUserToken") or "").strip()
        self.alert_email_secret = str(g("DASHBOARDS_ALERT_EMAIL") or "").strip()
        # Recordings playback (3.93.0): a Synology Surveillance Station user
        # that may view and play back. All three, or the feature stays off.
        # Never logged.
        self._ss_set_credentials(g("SYNOLOGY_SS_URL") or p("synologyUrl"),
                                 g("SYNOLOGY_SS_USER") or p("synologyUser"),
                                 g("SYNOLOGY_SS_PASSWORD") or p("synologyPassword"))
        _ss_given = [bool(self.ss_url), bool(self.ss_user), bool(self.ss_password)]
        if any(_ss_given) and not all(_ss_given):
            log("[Recordings] Recordings playback needs the Synology's address, user and password; "
                "one is missing, so it stays off. Set SYNOLOGY_SS_URL, SYNOLOGY_SS_USER and "
                "SYNOLOGY_SS_PASSWORD in IndigoSecrets.py, or fill in the Synology fields in "
                "Plugins > Dashboards > Configure.", level="WARNING")
        for name in ("OWM_API_KEY", "HISTORY_PG_HOST", "HISTORY_PG_USER", "HISTORY_PG_PASSWORD",
                     "HISTORY_PG_DATABASE"):
            g(name)                             # used elsewhere, and named here with the rest
        if wrong:
            log(f"[Config] {' and '.join(wrong)} in IndigoSecrets.py "
                f"{'is' if len(wrong) == 1 else 'are'} not text, so {'it is' if len(wrong) == 1 else 'they are'} "
                f"not used. Put quotes round the value, and no comma after it.", level="ERROR")

    def menuRegenerateConfig(self, valuesDict=None, typeId=None):
        """Menu: re-read IndigoSecrets, rewrite config.js AND re-sync the HTML
        pages into Web Assets/public/ without a restart. Useful after editing
        IndigoSecrets.py or any page in the bundle's static/pages/ folder.
        GUI-only installs (no IndigoSecrets.py) keep their PluginConfig
        credentials — the old version dropped them and wiped api_url/api_key
        to empty strings here."""
        secrets_mod, problem = load_secrets(again=True)
        if problem:
            log(f"[Menu] {problem} The logins and keys in use have been kept. Put the line right, then "
                f"{'restart the plugin' if self._no_secrets_at_start else 'choose this menu item again'}.",
                level="ERROR")
        else:
            self._resolve_credentials(self.pluginPrefs, secrets_mod)
            if self._no_secrets_at_start:
                log("[Menu] IndigoSecrets.py can be read again. Restart the plugin, as some of what is in "
                    "it is only read at the start.")
        self._sync_pages_to_public()
        self._write_config_js()
        return True

    def validatePrefsConfigUi(self, valuesDict):
        """Check the Configure dialog before it saves. Only Extra trusted
        networks needs it (3.60.0): a typing mistake there would otherwise be
        dropped with a warning in the log, which is easy to miss."""
        errors = indigo.Dict()
        _nets, bad = parse_trusted_subnets(valuesDict.get("trustedSubnets", ""))
        if bad:
            errors["trustedSubnets"] = (
                f"Not a network: {', '.join(bad)}. Write each one like 192.168.2.0/24, "
                f"separated by commas. 0.0.0.0/0 is refused because it would trust the "
                f"whole internet.")
        if errors:
            return (False, valuesDict, errors)
        return (True, valuesDict)

    def closedPrefsConfigUi(self, valuesDict, userCancelled):
        """Apply Configure changes LIVE. Every pref cached at __init__ was
        previously restart-only — including the bootstrapKeySeed security
        toggle, which read as saved-and-done in the dialog while the old value
        stayed in force. Camera list/swap-out changes still need a restart
        (they rebuild go2rtc + the pollers) and say so."""
        if userCancelled:
            return
        prefs = valuesDict or {}
        self._apply_log_level(prefs.get("logLevel", 20))
        # The dialog always carries the checkbox; should it ever not, keep what
        # is in force rather than fall back to a default (3.46.0: the default
        # changed, and a save must never be what flips it).
        self.bootstrap_key_seed = as_bool(prefs.get("bootstrapKeySeed"),
                                          getattr(self, "bootstrap_key_seed", False))
        self._set_trusted_subnets(prefs.get("trustedSubnets", ""))
        self.log_activity = as_bool(prefs.get("logActivityToEventLog"), False)
        secrets_mod, problem = load_secrets()
        if problem:
            secrets_mod, problem = load_secrets(again=True)     # it may have been put right since
        if problem:
            log(f"[Prefs] {problem} Only what is in Configure is used. Put the line right, then restart "
                f"the plugin.", level="ERROR")
        old_creds = (self.cam_user, self.cam_pass, dict(self.cam_logins or {}))
        self._resolve_credentials(prefs, secrets_mod)
        # Pressing Save in Configure is the confirmation that approves the
        # camera addresses for the shared login (3.46.0): the ones saved on the
        # Settings page now, and the ones running. Logged, with any new ones
        # named, so an address approved by accident is visible.
        try:
            saved = _parse_cameras((getattr(self, "cfg_store", None) or {}).get("cameras") or [])
            hosts = {c.get("host") for c in saved if isinstance(c, dict)}
            hosts |= {c.get("host") for c in (self.cameras or ()) if isinstance(c, dict)}
            before = set(self.cam_login_hosts or ())
            self._record_camera_login_hosts(hosts, "Configure saved", prefs=valuesDict)
            if set(self.cam_login_hosts or ()) - before and self.cameras:
                self.logger.info("[Prefs] newly approved camera addresses get the shared login "
                                 "on the next plugin restart")
        except Exception as exc:
            self.logger.warning(f"[Prefs] could not record the approved camera addresses: {exc}")
        try:
            self._write_config_js()
        except Exception as exc:
            self.logger.warning(f"[Prefs] config.js rewrite failed: {exc}")
        # Weather fields were startup-only and the dialog never said so
        # (v2.95.2): re-arm the thread so a key or coordinate entered here
        # takes effect now. _start_weather_thread is a no-op on blank values.
        try:
            self._stop_weather_thread()
            self._weather_stop = threading.Event()
            self._weather_thread = None
            self._start_weather_thread()
        except Exception as exc:
            self.logger.warning(f"[Prefs] weather thread restart failed: {exc}")
        if (self.cam_user, self.cam_pass, dict(self.cam_logins or {})) != old_creds and self.cameras:
            self.logger.info("[Prefs] camera credentials changed — go2rtc and the snapshot "
                             "poller pick them up on the next plugin restart")

    # --------------------------------------------------------
    # One-time setup links (v1.20.1)
    # --------------------------------------------------------
    # A setup link seeds a browser that can't reach the :8177 /bootstrap
    # endpoint (i.e. anything arriving over the Indigo reflector). The menu
    # item writes setup-<token>.json (the key payload) plus setup-qr-<token>.svg
    # (a QR of the redeem URL) into the public folder under a high-entropy
    # unguessable name. setup.html redeems the token: it fetches the JSON,
    # stores the key in localStorage, then calls the burnSetupToken endpoint
    # (now authenticated — it has the key) so the files are deleted on first
    # use. Unredeemed links are swept by TTL from the camera poll loop.

    SETUP_LINK_TTL_SECONDS = 600          # unredeemed links die after 10 min
    _SETUP_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{20,64}$")

    def _cleanup_setup_links(self, force_all=False):
        """Delete expired (or all, on shutdown/startup) setup-link artefacts."""
        pub = self._public_dashboards_dir()
        try:
            names = os.listdir(pub)
        except Exception:
            return
        now = time.time()
        for name in names:
            if not (name.startswith("setup-") and name.endswith((".json", ".svg"))):
                continue
            path = os.path.join(pub, name)
            try:
                expired = (now - os.path.getmtime(path)) > self.SETUP_LINK_TTL_SECONDS
                if force_all or expired:
                    os.remove(path)
                    log(f"[SetupLink] Removed {'stale ' if not force_all else ''}{name}")
            except Exception:
                pass

    # --------------------------------------------------------
    # Plugin-provided MCP tools (v3.12.0)
    # --------------------------------------------------------

    def handle_mcp_tool_invoke(self, action, dev=None, callerWaitingForResult=True):
        """The hidden mcp_tool_invoke action. An Indigo MCP server that reads
        Contents/Resources/mcp-manifest.json calls it with props
        {"tool": <bare name>, "arguments": <JSON string>} and gets a JSON-string
        envelope back; the work is done by mcp_tools.dispatch(), imported here
        and nowhere else so a fault in it can never reach startup.

        Every hidden action is also an IWS endpoint. A request arriving that
        way carries IWS's request props and no "tool", and is answered with a
        404 reply dict rather than a tool: the tools are for a co-operating
        plugin, not for a browser with the API key."""
        try:
            props = dict(getattr(action, "props", None) or {})
        except Exception:
            props = {}
        if "tool" not in props and any(
                k in props for k in ("incoming_request_method", "incoming_request_id",
                                     "request_body", "url_query_args", "request_headers")):
            return self._evo_reply({"error": "not an HTTP endpoint"}, status=404)
        try:
            import mcp_tools
            raw = props.get("arguments", "{}")
            try:
                arguments = json.loads(raw) if isinstance(raw, str) else dict(raw or {})
            except Exception as exc:
                return mcp_tools.err("validation", f"arguments must be a JSON object string: {exc}")
            return mcp_tools.dispatch(self, str(props.get("tool") or ""), arguments)
        except Exception as exc:
            self.logger.error(f"[MCP] tool invocation failed: {exc}")
            return json.dumps({"status": "error",
                               "error": {"type": "internal", "message": str(exc)}})

    # --------------------------------------------------------
    # History queries (v2.4.0) — read-only over SQL Logger's DB
    # --------------------------------------------------------
    # Indigo's stock SQL Logger plugin has been recording every device state
    # change into Logs/indigo_history.sqlite all along (one table per device,
    # lowercased state names as TEXT columns, UTC ts). These queries are
    # strictly READ-ONLY (sqlite URI mode=ro) so we can never disturb the
    # logger, and column names are validated against the live table schema
    # so no caller-supplied identifier ever reaches SQL.


    # --------------------------------------------------------
    # Timeline replay (v2.40.0) — assemble one local day of the house's
    # activity into lanes (presence, lights, doors, heating) + a battery/solar
    # trace, from the SQL Logger history. Powers timeline.html.
    # --------------------------------------------------------


    # One shared helper (dash_util, v3.30.0): the mixins use it too.
    _as_bool01 = staticmethod(as_bool01)


    def _device_name(self, dev_id):
        try:
            return indigo.devices[dev_id].name
        except Exception:
            return f"#{dev_id}"

    # --------------------------------------------------------
    # Solar string hours (v2.79.0) — per-hour per-string energy for the
    # Energy page's stacked hourly chart, integrated from the SQL-logged
    # pv1Watts..pv4Watts states (SigenEnergyManager v5.67.0).
    # --------------------------------------------------------


    def handleLaundryPlan(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/laundryPlan/
        Serves the laundry plan the companion script last worked out. Bearer-authed
        upstream by IWS like every /message route — see _run_appliance_scheduler for why
        this is not a static file under /public."""
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused
        if not self._sigen_available():
            return self._evo_reply(
                {"ok": False, "reason": "sem_absent",
                 "error": "the laundry plan needs the SigenEnergyManager plugin, which is "
                          "not installed on this server"}, status=200)
        plan = self._read_laundry_plan()
        if plan is None:
            return self._evo_reply(
                {"ok": False,
                 "error": "no plan yet — Appliance_Scheduler.py has not run, or could not "
                          "see the solar forecast"}, status=200)
        plan = dict(plan)
        plan["ok"] = True
        return self._evo_reply(plan)

    def handleLaundryDeadline(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/laundryDeadline/
        Body: {"appliance": "washing_machine", "deadline": "HH:MM"} to say when that
        appliance must be finished by, or {"deadline": ""} to go back to the default.
        The appliance key defaults to washing_machine for older callers.

        Replans immediately and returns the new plan, so the page shows the answer to the
        question just asked rather than the previous one until the next tick.
        """
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply

        wanted = normalise_deadline(payload.get("deadline", ""))
        if wanted is None:
            return self._evo_reply(
                {"ok": False, "error": "deadline must be a time like 16:00, or empty"},
                status=400)

        # Which appliance. The key names the variable, so it has to be checked as tightly as
        # the time is: this writes an Indigo variable, and a key of "../../x" or one carrying
        # a space would create a variable nothing can ever read back.
        key = normalise_appliance_key(payload.get("appliance", "washing_machine"))
        if key is None:
            return self._evo_reply(
                {"ok": False, "error": "appliance must be a key like washing_machine"},
                status=400)

        name = f"{key}_deadline"
        try:
            if name in indigo.variables:
                indigo.variable.updateValue(indigo.variables[name].id, wanted)
            else:
                indigo.variable.create(name, wanted)
        except Exception as exc:
            self.logger.error(f"[Laundry] could not set the deadline: {exc}")
            return self._evo_reply({"ok": False, "error": str(exc)}, status=500)

        # A key of its own for every request: each deadline change must replan,
        # never reuse the previous run's answer. Nothing asks for an old key
        # again, so its result is dropped once read (review 24-09-2026): each
        # one used to sit in the LRU, pushing out timeline days held for the
        # session, and a failed run's entry was never cleared at all.
        prev = getattr(self, "_laundry_seq", 0)
        self._offpath_forget(f"laundry-replan:{prev}")
        self._laundry_seq = prev + 1
        rkey = f"laundry-replan:{self._laundry_seq}"
        state, plan = self._offpath_get(
            rkey, self._replan_laundry,
            self.LAUNDRY_REPLAN_TTL, wait=self.LAUNDRY_REPLAN_WAIT)
        if state != "pending":
            self._offpath_forget(rkey)
        if state == "failed":
            return self._evo_reply({"ok": False, "error": plan}, status=500)
        reply = {"ok": True, "appliance": key, "deadline": wanted}
        if state == "fresh":
            reply["plan"] = plan
        else:
            # Still replanning. Hand back the plan as it stands so the page
            # can tell when the new one lands (its "generated" changes).
            reply["pending"] = True
            reply["plan"] = self._read_laundry_plan()
        return self._evo_reply(reply)

    def _replan_laundry(self):
        """Off-path producer: run the scheduler once and return its plan.

        While Script Ticker runs the scripts, ask IT to run this one and wait
        (v3.31.0), so the scheduler never runs in two hosts at once. If the
        request cannot be made, run it here — a deadline change must replan.

        If the ticker TOOK the job and reports it failed, that is raised
        (review 24-09-2026) so the page is told the replan did not happen. It
        used to be logged at DEBUG and the previous plan handed back as the
        answer to the new deadline."""
        if self._ticker_running():
            try:
                reply = indigo.server.getPlugin(self._TICKER_PLUGIN_ID).executeAction(
                    "runJob", props={"job": "laundry"}, waitUntilDone=True)
                # The reply crosses hosts as an indigo.Dict, which is NOT a
                # dict subclass — read it through its mapping methods.
                reply = dict(reply) if hasattr(reply, "keys") else {}
            except Exception as exc:
                self.logger.debug(f"[Laundry] Script Ticker did not take the replan ({exc}); "
                                  f"running it here")
            else:
                if not reply.get("ok"):
                    # The worker logs this one line at WARNING, with the key.
                    raise RuntimeError(f"Script Ticker could not replan the laundry: "
                                       f"{reply.get('error') or 'no reason given'}")
                return self._read_laundry_plan()
        # The local run gets the same rule as the ticker's (review 02-10-2026):
        # a failed run must not hand the previous plan back as the new one.
        if self._run_appliance_scheduler() is False:
            why = self.__dict__.get("_script_errors", {}).get("laundry") or \
                "Appliance_Scheduler.py is missing or failed, see the log"
            raise RuntimeError(f"Could not replan the laundry: {why}")
        return self._read_laundry_plan()

    def handleVerifyPin(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/verifyPin/
        Body: {"pin": "<entered>"}. Server-side comparison so the PIN value
        never reaches the browser. NOTE: this is a speed bump for paired
        devices (kids on the iPad), NOT a security boundary — a paired
        browser already holds the full API key."""
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply
        pin = str(payload.get("pin") or "")
        if not self.control_pin:
            return self._evo_reply({"ok": True, "valid": True, "note": "no PIN configured"})
        import hmac
        # Brute-force friction WITHOUT time.sleep — every handler and callback
        # shares ONE dispatch thread, so sleeping here froze the whole plugin
        # for half a second per wrong guess: a self-DoS anyone with the API
        # key could drive. A timestamp lockout gives the same pacing for free.
        nowp = time.time()
        if nowp < getattr(self, "_pin_locked_until", 0):
            return self._evo_reply({"ok": True, "valid": False,
                                    "note": "try again in a moment"})
        # bytes, not str: compare_digest() raises TypeError on a str with any
        # non-ASCII character, and a stray "é" in the PIN box 500'd the
        # endpoint rather than answering "no" (v2.95.1).
        valid = hmac.compare_digest(pin.encode("utf-8"),
                                    str(self.control_pin).encode("utf-8"))   # constant-time (v2.38.0)
        if not valid:
            self._pin_locked_until = nowp + 0.5
            self.logger.warning("[PIN] Incorrect control PIN entered")
        return self._evo_reply({"ok": True, "valid": valid})

    # ── applyColour (v2.94.0) ────────────────────────────────────────────
    # The colour sequence used to run in the BROWSER: turnOn, then
    # setBrightness, then setColorLevels, three separate round trips in a fixed
    # order, each in an empty `catch {}`. A phone that locked, backgrounded the
    # tab or lost signal between them left the lamp half-set — the wrong colour,
    # or full brightness with last night's film colour still on it — and nothing
    # anywhere said so. Ordered multi-step work belongs on the server, where the
    # steps cannot be interrupted by the screen going off.
    #
    # No sleeps anywhere in here on purpose. Every handler and callback in this
    # plugin shares ONE dispatch thread, so a blocking pause would freeze the
    # whole plugin — and the three IOM calls queue to the owning plugin and
    # return at once, so none is needed.
    @staticmethod
    def _colour_levels_from(payload):
        """Pull the setColorLevels keys out of a request body, validating each.

        Returns (levels, error). A bad key or an out-of-range value is an
        ERROR, never a clamp: clamping turns a caller's mistake into a light
        that quietly did something else, which is much harder to notice than a
        refusal."""
        levels = {}
        for key, (lo, hi) in _COLOUR_LEVEL_KEYS.items():
            if key not in payload or payload[key] is None or str(payload[key]).strip() == "":
                continue
            try:
                val = float(payload[key])
            except (TypeError, ValueError):
                return None, f"{key} is not a number"
            if not (lo <= val <= hi):
                return None, f"{key} must be between {lo} and {hi}"
            levels[key] = int(round(val))
        return levels, None

    def _device_command_blocked(self, dev):
        """(reason, http_status) if a command to `dev` would be SWALLOWED, else
        (None, None). Indigo does not raise for either case: a device whose
        communication is disabled ignores the action and logs 'Ignored'; a
        device whose owning plugin is stopped gets 'unable to execute action'
        in the log and nothing else. Both used to come back as ok:true."""
        if not getattr(dev, "enabled", True):
            return "device communication is disabled in Indigo — the command would be ignored", 409
        pid = getattr(dev, "pluginId", "") or ""
        if pid:
            try:
                owner = indigo.server.getPlugin(pid)
                # Not installed is a refusal too (3.74.0, CliveS). The id is
                # read off the device, so it is no typo: it names a plugin
                # that has been removed, and Indigo swallows a command to its
                # device as it does for a stopped one. It used to be reported
                # as done. Every device in a healthy install, Indigo's own
                # Z-Wave and virtual devices included, names an installed
                # plugin (checked on 26-Nov-2026: 24 of 24 here).
                if not owner.isInstalled():
                    return ("its plugin is no longer installed, so nothing can act on "
                            "the command"), 503
                if not owner.isRunning():
                    disp = getattr(owner, "pluginDisplayName", "") or pid
                    return f"{disp} is not running — the command would be swallowed", 503
            except Exception:
                # The question could not be asked: that alone refuses nothing.
                pass
        return None, None

    def handleChargerMode(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/chargerMode/

        Body: {"deviceId": N, "mode": "fast"|"eco"|"ecoPlus"|"stopped"}

        The Energy page's mode buttons for a car charger (3.57.0). The Indigo
        HTTP API has no command for another plugin's action, so this checks the
        request and hands it to the Zappi plugin's own Set Mode action, which
        stays the one place that talks to the charger and tells its export
        guard a person chose the mode. waitUntilDone=False: that action only
        queues the command, and this handler runs on the web server's single
        dispatch thread, so it must never wait on another plugin."""
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply
        mode = str(payload.get("mode") or "").strip()
        if mode not in CHARGER_MODES:
            return self._evo_reply({"ok": False, "error": f"unknown mode {mode!r}"}, status=400)
        # Only a charger: this must not become a way to fire any plugin's
        # "setMode" at any device.
        dev, reply = self._charger_target(payload)
        if reply:
            return reply
        reply = self._charger_send(dev, "setMode", {"mode": mode})
        if reply:
            return reply
        # 202: accepted and passed on. The charger's own reply comes back as the
        # device's mode state, which the page watches for.
        return self._evo_reply({"ok": True, "device": dev.name, "mode": mode}, status=202)

    def _charger_target(self, payload):
        """(dev, None) for a request naming a usable car charger, or
        (None, reply). Shared by chargerMode and chargerBoost so the two can
        never disagree about what counts as a charger."""
        try:
            dev_id = int(payload.get("deviceId"))
        except (TypeError, ValueError, OverflowError):
            return None, self._evo_reply({"ok": False, "error": "deviceId must be a number"}, status=400)
        if dev_id not in indigo.devices:
            return None, self._evo_reply({"ok": False, "error": f"no device {dev_id}"}, status=404)
        dev = indigo.devices[dev_id]
        if dev.pluginId != CHARGER_PLUGIN_ID or dev.deviceTypeId != CHARGER_DEVICE_TYPE:
            return None, self._evo_reply({"ok": False, "error": f"{dev.name} is not a car charger"}, status=400)
        blocked, status = self._device_command_blocked(dev)
        if blocked:
            self.logger.warning(f"[Charger] {dev.name}: refused — {blocked}")
            return None, self._evo_reply({"ok": False, "device": dev.name, "error": blocked}, status=status)
        return dev, None

    def _charger_send(self, dev, action_id, props):
        """Hand a command to the Zappi plugin's own action, never waiting (this
        is the web server's single dispatch thread). A reply for the page."""
        try:
            indigo.server.getPlugin(CHARGER_PLUGIN_ID).executeAction(
                action_id, deviceId=dev.id, props=props, waitUntilDone=False)
        except Exception as exc:            # noqa: BLE001 — report, never swallow
            self.logger.warning(f"[Charger] {dev.name}: could not pass on {action_id} ({exc})")
            return self._evo_reply({"ok": False, "device": dev.name, "error": str(exc)}, status=502)
        return None

    def handleChargerBoost(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/chargerBoost/

        Body: {"deviceId": N, "action": "start", "kwh": 1-99}
           or {"deviceId": N, "action": "stop"}

        The Energy page's boost buttons (3.58.0), carried out by the Zappi
        plugin's own Boost / Stop Boost actions. A start outside Eco or Eco+ is
        refused HERE with the reason: the Zappi plugin would only log a warning,
        and the page would be left waiting for a boost that was never sent."""
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply
        what = str(payload.get("action") or "").strip()
        if what not in ("start", "stop"):
            return self._evo_reply({"ok": False, "error": "action must be start or stop"}, status=400)
        kwh = None
        if what == "start":
            try:
                kwh = int(payload.get("kwh"))
            except (TypeError, ValueError, OverflowError):
                return self._evo_reply({"ok": False, "error": "kwh must be a whole number"}, status=400)
            if not 1 <= kwh <= CHARGER_BOOST_MAX_KWH:
                return self._evo_reply({"ok": False, "error": f"kwh must be 1 to {CHARGER_BOOST_MAX_KWH}"}, status=400)
        dev, reply = self._charger_target(payload)
        if reply:
            return reply
        if what == "start":
            mode = str(dev.states.get("mode", "") or "")
            if mode not in CHARGER_BOOST_MODES:
                shown = {"fast": "Fast", "stopped": "Stopped"}.get(mode, mode or "an unknown mode")
                return self._evo_reply({"ok": False, "device": dev.name,
                                        "error": f"a boost only works in Eco or Eco+, and the charger is in {shown}"},
                                       status=409)
            reply = self._charger_send(dev, "boost", {"kwh": str(kwh)})
        else:
            reply = self._charger_send(dev, "stopBoost", {})
        if reply:
            return reply
        return self._evo_reply({"ok": True, "device": dev.name, "action": what, "kwh": kwh}, status=202)

    def handleLevoitControl(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/levoitControl/

        Body: {"deviceId": N, "command": "fanSpeed"|"mode"|"autoPreference"|
               "childLock"|"display", "value": ...}

        The Air page's controls (3.63.0). The Indigo HTTP API has no command
        for another plugin's action, so this checks the request and hands it to
        the Levoit Purifier plugin's own action, which checks it again, sends
        it to VeSync and reads the purifier back. On and off are not here: the
        device is a relay, so the page uses turnOn / turnOff like any switch.
        waitUntilDone=False: this handler runs on the web server's single
        dispatch thread, so it must never wait on another plugin.

        The mode, fan speed and automatic setting are checked against the
        purifier's own lists where the Levoit plugin publishes them (3.77.0:
        pet on a Vital 100S, turbo on an Everest Air), else against the fixed
        Core 400S lists. The page offers the same lists, but is never trusted."""
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply
        command = str(payload.get("command") or "").strip()
        spec = LEVOIT_COMMANDS.get(command)
        if spec is None:
            return self._evo_reply({"ok": False, "error": f"unknown command {command!r}"}, status=400)
        action_id, prop, _fixed = spec
        raw = payload.get("value")
        # A bool is refused rather than read as 1 or 0: true is not a fan speed.
        value = "" if isinstance(raw, bool) or raw is None else str(raw).strip()
        # Only a Levoit purifier: this must not become a way to fire any
        # plugin's actions at any device.
        try:
            dev_id = int(payload.get("deviceId"))
        except (TypeError, ValueError, OverflowError):
            return self._evo_reply({"ok": False, "error": "deviceId must be a number"}, status=400)
        if dev_id not in indigo.devices:
            return self._evo_reply({"ok": False, "error": f"no device {dev_id}"}, status=404)
        dev = indigo.devices[dev_id]
        if dev.pluginId != LEVOIT_PLUGIN_ID or dev.deviceTypeId != LEVOIT_DEVICE_TYPE:
            return self._evo_reply({"ok": False, "error": f"{dev.name} is not an air purifier"}, status=400)
        allowed = levoit_allowed(dev.states, command)
        if value not in allowed:
            return self._evo_reply({"ok": False, "device": dev.name,
                                    "error": self._levoit_refusal(dev.name, command, value, allowed)}, status=400)
        blocked, status = self._device_command_blocked(dev)
        if blocked:
            self.logger.warning(f"[Air] {dev.name}: refused — {blocked}")
            return self._evo_reply({"ok": False, "device": dev.name, "error": blocked}, status=status)
        try:
            indigo.server.getPlugin(LEVOIT_PLUGIN_ID).executeAction(
                action_id, deviceId=dev.id, props={prop: value}, waitUntilDone=False)
        except Exception as exc:            # noqa: BLE001 — report, never swallow
            self.logger.warning(f"[Air] {dev.name}: could not pass on {action_id} ({exc})")
            return self._evo_reply({"ok": False, "device": dev.name, "error": str(exc)}, status=502)
        # 202: accepted and passed on. The purifier's own answer comes back as
        # the device's states, which the page watches for.
        return self._evo_reply({"ok": True, "device": dev.name, "command": command, "value": value},
                               status=202)

    # What each list command is called in a refusal (3.77.0).
    LEVOIT_REFUSAL_WORDS = {"mode": ("mode", "modes"), "fanSpeed": ("fan speed", "fan speeds"),
                            "autoPreference": ("setting for automatic mode", "settings for automatic mode"),
                            "childLock": ("child lock setting", "child lock settings"),
                            "display": ("display light setting", "display light settings")}

    @classmethod
    def _levoit_refusal(cls, name, command, value, allowed):
        """'Hall Purifier has no fan speed 4 (its fan speeds are 1, 2 and 3)',
        with no full stop: the page shows it after "Could not send that: "."""
        one, many = cls.LEVOIT_REFUSAL_WORDS.get(command, (command, command))
        value = value[:40]                     # it came from the request; keep the echo short
        if not value:
            asked = f"such {one}"
        elif command == "fanSpeed":
            asked = f"{one} {value}"
        else:
            asked = f"{value} {one}"
        items = list(allowed)
        if not items:
            return f"{name} has no {asked} (it has none)"
        if len(items) == 1:
            return f"{name} has no {asked} (its only {one} is {items[0]})"
        return f"{name} has no {asked} (its {many} are {', '.join(items[:-1])} and {items[-1]})"

    def handleLevoitEnergy(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/levoitEnergy/

        Body: {"deviceId": N} - a Levoit purifier.

        The Air page's power and running cost (3.63.0), from the plug the
        purifier is set to run from in its own settings ("Plug it is on").
        Reply: {"ok", "plug": {id, name} | null, "today": {kwh, pence} | null,
        "week": {kwh, pence, since, unpriced} | null,
        "rate": {pence, words} | null}.
        The figures are that plug's row in the Plugs page's own report, so the
        two pages cannot say different things. Every kWh is priced at Flux's
        cheap rate: the house runs it from the battery, which is filled at that
        rate (CliveS, 24-10-2026)."""
        payload, _reply = self._request_body(action)
        if _reply:
            return _reply
        try:
            dev_id = int(payload.get("deviceId"))
        except (TypeError, ValueError, OverflowError):
            return self._evo_reply({"ok": False, "error": "deviceId must be a number"}, status=400)
        if dev_id not in indigo.devices:
            return self._evo_reply({"ok": False, "error": f"no device {dev_id}"}, status=404)
        pur = indigo.devices[dev_id]
        if pur.pluginId != LEVOIT_PLUGIN_ID or pur.deviceTypeId != LEVOIT_DEVICE_TYPE:
            return self._evo_reply({"ok": False, "error": f"{pur.name} is not an air purifier"}, status=400)
        plug_id = self._power_plug(pur)
        if not plug_id:
            return self._evo_reply({"ok": True, "plug": None})
        state, result = self._plug_report()
        if state == "fresh":
            return self._evo_reply(self._levoit_energy(plug_id, result))
        if state == "failed":
            self.logger.warning(f"[Air] energy for plug {plug_id} failed: {result}")
            return self._evo_reply({"ok": False, "error": str(result)}, status=500)
        return self._evo_reply({"ok": False, "pending": True, "error": "still adding it up"}, status=503)

    def _levoit_energy(self, plug_id, report):
        """The Air page's reply: one plug's row of the Plugs page's report. A plug
        the page does not list, and today for a plug that is not answering, have
        no figure."""
        plug = indigo.devices[plug_id]
        row = next((p for p in report["plugs"] if p["id"] == plug_id), None)
        today = week = None
        if row is not None:
            if row["answering"]:
                today = {"kwh": row["today"]["kwh"], "pence": row["today"]["pence"]}
            if row["week"]["kwh"] is not None:
                recorded = [i for i, d in enumerate(row["days"][-7:]) if d["kwh"] is not None]
                since = None
                if recorded and recorded[0] > 0:          # history starts part-way through the week
                    first = report["days"][-7:][recorded[0]]
                    since = datetime.strptime(first, "%Y-%m-%d").strftime("%A %-d %B")
                week = {"kwh": row["week"]["kwh"], "pence": row["week"]["pence"],
                        "unpriced": row["week"]["unpriced"], "since": since,
                        # Days inside the sum's own span that are not in it.
                        "missing": sum(1 for d in row["days"][-7:][recorded[0] if recorded else 0:]
                                       if d["kwh"] is None)}
        return {"ok": True, "plug": {"id": plug.id, "name": plug.name},
                "today": today, "week": week, "rate": report["rate"], "at": report["at"]}

    def handleApplyColour(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/applyColour/

        Body, either:
            {"deviceId": N, "preset": "warm"}
            {"deviceId": N, "brightness": 0-100, "<levelKey>": v, ...}

        Runs turn-on -> brightness -> colour IN ORDER on the server and reports
        what actually happened, step by step. Each step is attempted even if an
        earlier one failed — a colour command works on a lamp that is off, it
        just is not visible yet — but a failure is RECORDED and returned, never
        swallowed the way the browser used to swallow it."""
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply

        try:
            dev_id = int(payload.get("deviceId"))
        except (TypeError, ValueError, OverflowError):     # inf from 1e999
            return self._evo_reply({"ok": False, "error": "deviceId must be a number"}, status=400)
        # `in` on the devices collection returns False for an unknown id rather
        # than raising, so this is a real existence check.
        if dev_id not in indigo.devices:
            return self._evo_reply({"ok": False, "error": f"no device {dev_id}"}, status=404)
        dev = indigo.devices[dev_id]
        blocked, status = self._device_command_blocked(dev)
        if blocked:
            self.logger.warning(f"[Colour] {dev.name}: refused — {blocked}")
            return self._evo_reply({"ok": False, "device": dev.name, "error": blocked},
                                   status=status)

        preset_key = str(payload.get("preset") or "").strip()
        if preset_key:
            preset = COLOUR_PRESETS.get(preset_key)
            if preset is None:
                return self._evo_reply({"ok": False, "error": f"unknown preset {preset_key!r}"},
                                       status=400)
            source = preset
        else:
            source = payload

        levels, err = self._colour_levels_from(source)
        if err:
            return self._evo_reply({"ok": False, "error": err}, status=400)

        brightness = None
        if source.get("brightness") is not None and str(source.get("brightness")).strip() != "":
            try:
                brightness = float(source["brightness"])
            except (TypeError, ValueError):
                return self._evo_reply({"ok": False, "error": "brightness is not a number"},
                                       status=400)
            if not (0 <= brightness <= 100):
                return self._evo_reply({"ok": False, "error": "brightness must be 0-100"},
                                       status=400)
            brightness = int(round(brightness))

        if not levels and brightness is None:
            return self._evo_reply({"ok": False, "error": "nothing to apply"}, status=400)

        steps = []

        def _step(name, fn):
            try:
                fn()
                steps.append({"step": name, "ok": True})
                return True
            except Exception as exc:            # noqa: BLE001 — report, never swallow
                steps.append({"step": name, "ok": False, "error": str(exc)})
                return False

        # Turn on first. A colour command lands on a lamp that is off, but it
        # is not visible until something switches it on, and the point of a
        # preset button is that the room changes.
        _step("turnOn", lambda: indigo.device.turnOn(dev.id))
        if brightness is not None:
            _step("setBrightness", lambda: indigo.dimmer.setBrightness(dev.id, value=brightness))
        if levels:
            _step("setColorLevels", lambda: indigo.dimmer.setColorLevels(dev.id, **levels))

        failed = [st for st in steps if not st["ok"]]
        if failed:
            self.logger.warning(
                f"[Colour] {dev.name}: "
                + ", ".join(f"{st['step']} failed ({st['error']})" for st in failed))
        return self._evo_reply({
            "ok": not failed,
            "device": dev.name,
            "preset": preset_key or None,
            "applied": {"brightness": brightness, "levels": levels},
            "steps": steps,
        }, status=200 if not failed else 502)

    def _pairing_base(self):
        """Where another device finds the pages at home. The address in
        Configure is as a rule this Mac's own 127.0.0.1, which on a phone or a
        tablet means the phone or the tablet."""
        base = (self.api_url or "").strip()
        if not base or "127.0.0.1" in base or "localhost" in base:
            base = self._lan_origin() or base or "http://localhost:8176"
        return base.rstrip("/")

    def menuShowGuestInfo(self, valuesDict=None, typeId=None):
        """Menu: log everything needed to provision a guest (read-only)
        device: an address that lets one device in, once, for ten minutes."""
        base = self._pairing_base()
        log("[Guest] Guest access — read-only, LAN/Tailscale only (port 8177 "
            "is never reachable from the internet):")
        log(f"[Guest]   Open this ON the guest device: {base}/public/dashboards/guest.html#{self._new_guest_invite()}")
        if "127.0.0.1" in base or "localhost" in base:
            log("[Guest]   This Mac's own network address was not found, so put it in place of "
                "127.0.0.1 or localhost there.", level="WARNING")
        log(f"[Guest]   It lets in one device, once, and stops working after {self.GUEST_INVITE_SECONDS // 60} minutes. "
            "Settings, under Guests, has an address that goes on working until you rotate it.")
        log("[Guest]   Guest devices cannot switch anything: they hold no API key. They can "
            "READ every device's name and state (so who is home, and which doors are open, "
            "are visible to them) and watch the cameras live.")
        gids, gnames = self._guest_variable_allow(getattr(self, "cfg_store", None))
        if gids or gnames:
            log(f"[Guest]   Variables a guest can read: {len(gids) + len(gnames)} "
                f"(guestVariables in Settings, under All the settings as text).")
        else:
            log("[Guest]   Variables: none (add names or ids to guestVariables in Settings, "
                "under All the settings as text, to share some).")
        if getattr(self, "bootstrap_key_seed", False):
            log("[Guest]   Auto-seed the API key to LAN browsers is ON, so any guest device on "
                "your network can take the full key instead. Untick it under Configure for the "
                "guest link to mean anything.", level="WARNING")
        log("[Guest]   To withdraw every guest device's access, use Plugins > Dashboards > "
            "Rotate Guest Link and Camera-Stills Folder.")
        return True

    def menuRotateGuestAndStills(self, valuesDict=None, typeId=None):
        """Menu (3.46.0): rotate the guest token and the camera-stills folder.

        The one way to take back what has been handed out: every guest device
        is un-paired at once, and anyone who learned the stills folder's name
        (it is readable over the reflector by anyone who knows it) loses the
        pictures. A snapshot write that was in flight when the old folder went
        can recreate it for a moment, so the sweep runs again a few seconds
        later."""
        rep = self._rotate_guest_and_stills()
        try:
            t = threading.Timer(5.0, self._sweep_legacy_stills)
            t.daemon = True
            t.start()
        except Exception as exc:
            log(f"[Rotate] could not schedule the second sweep: {exc}", level="WARNING")
        try:
            self._write_config_js()
        except Exception as exc:
            log(f"[Rotate] config.js rewrite failed: {exc}", level="WARNING")
        log("[Rotate] Guest link and camera-stills folder rotated.")
        log("[Rotate]   Every guest device is now un-paired, and every guest address given out "
            "before now has stopped working. To let a device back in, give it a new one: Plugins > "
            "Dashboards > Show Guest Access Info, or Settings, under Guests. A camera already playing "
            "live on one of them can go on until that page is closed or reloaded.")
        log("[Rotate]   The camera pictures now live in a new secret folder and the old one "
            + ("has been deleted." if rep.get("removedOld") else "could NOT be deleted (see below).")
            + " Reload any dashboard page that is open, or its camera pictures stop.")
        log("[Rotate]   Your own paired devices keep working: the API key is unchanged. To "
            "change that, make a new key in your Indigo account and pair each device again.")
        for problem in rep.get("problems") or []:
            log(f"[Rotate]   Problem: {problem}", level="WARNING")
        return True

    def _prune_change_ledger(self):
        """Drop ledger entries no client could still ask about — changedSince
        forces a full refetch for anything older than 600s, so an hour's grace
        is plenty. Keeps both dicts bounded."""
        cutoff = time.time() - 3600
        for ledger in (self._dev_changes, self._dev_deleted):
            for dev_id, ts in list(ledger.items()):
                # Re-check the LIVE value before popping: deviceUpdated (main
                # thread) can refresh an entry between our snapshot and the
                # pop, and blindly popping would delete a fresh change — the
                # client would then miss it until the 5-min full resync.
                if ts < cutoff and ledger.get(dev_id, cutoff) < cutoff:
                    ledger.pop(dev_id, None)

    def menuGenerateSetupLink(self, valuesDict=None, typeId=None):
        """Menu: generate a one-time setup link (+ QR) that seeds a browser
        with the API key. Single-use (burned on redeem) and TTL-limited."""
        if not self.api_key:
            log("[SetupLink] No API key available (IndigoSecrets/PluginConfig) — "
                "cannot generate a setup link", level="ERROR")
            return False

        token = _stdlib_secrets.token_urlsafe(24)
        pub   = self._public_dashboards_dir()
        try:
            with open(os.path.join(pub, f"setup-{token}.json"), "w", encoding="utf-8") as f:
                json.dump({"apiKey": self.api_key}, f)
        except Exception as exc:
            log(f"[SetupLink] Could not write setup payload: {exc}", level="ERROR")
            return False

        # Redeem URLs — LAN always, reflector too if configured. The QR encodes
        # the reflector URL when available (phones scanning a QR are usually
        # the away-from-home case), falling back to the LAN URL.
        # A loopback api_url (which the config help itself recommends) makes
        # a useless pairing link — the PHONE scanning the QR is not the
        # server. Substitute the detected LAN address in that case.
        base = self._pairing_base()
        lan_url = f"{base}/public/dashboards/setup.html#{token}"
        refl_url = ""
        try:
            refl = (indigo.server.getReflectorURL() or "").rstrip("/")
            if refl:
                refl_url = f"{refl}/public/dashboards/setup.html#{token}"
        except Exception:
            pass

        qr_note = "QR not generated (qrcode package not installed yet — restart plugin to pip-install)"
        try:
            import qrcode
            import qrcode.image.svg
            # The QR carries the LAN address (v2.96.1). It used to carry the
            # reflector address on the theory that a phone scanning a QR is
            # away from home — but a phone is paired ONCE and keeps that
            # origin for ever, so a phone paired at home fetched every camera
            # still through Indigo's servers from the sofa. The reflector
            # link is still in the log for pairing a device that is away.
            img = qrcode.make(lan_url,
                              image_factory=qrcode.image.svg.SvgPathImage)
            img.save(os.path.join(pub, f"setup-qr-{token}.svg"))
            qr_base = base
            qr_note = f"QR (open on this Mac, scan with the phone): {qr_base}/public/dashboards/setup-qr-{token}.svg"
        except Exception as exc:
            qr_note = f"QR not generated ({exc})"

        log("[SetupLink] One-time setup link created — single use, expires in "
            f"{self.SETUP_LINK_TTL_SECONDS // 60} minutes:")
        log(f"[SetupLink]   LAN:       {lan_url}")
        if refl_url:
            log(f"[SetupLink]   Reflector: {refl_url}")
        log(f"[SetupLink]   {qr_note}")
        # Put the square code on this Mac's screen (3.116.0). The log cannot
        # show a picture, and its address looked like one more link to open on
        # the phone.
        if qr_note.startswith("QR (open"):
            try:
                import webbrowser
                webbrowser.open(f"{base}/public/dashboards/setup-qr-{token}.svg", new=2)
            except Exception as exc:
                self.logger.debug(f"[SetupLink] the QR code was not opened here: {exc}")
        return True

    def handleBurnSetupToken(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/burnSetupToken/
        Body: {"token": "<token>"}  (Bearer-authenticated by IWS upstream)
        Deletes the one-time setup files so a redeemed link cannot be reused."""
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply
        token = str(payload.get("token") or "").strip()

        if not self._SETUP_TOKEN_RE.match(token):
            return self._evo_reply({"ok": False, "error": "bad token format"}, status=400)

        pub = self._public_dashboards_dir()
        removed, failed = 0, ""
        for name in (f"setup-{token}.json", f"setup-qr-{token}.svg"):
            try:
                os.remove(os.path.join(pub, name))
                removed += 1
            except FileNotFoundError:
                pass
            except Exception as exc:
                failed = type(exc).__name__
        if failed:
            # Never by name: the name is the link, and it still works.
            self.logger.warning(f"[SetupLink] A setup link that has been used could not be removed ({failed}). "
                                f"It is tried again within ten minutes.")
        elif removed:
            self.logger.info(f"[SetupLink] Setup link redeemed and burned ({removed} file(s))")
        return self._evo_reply({"ok": not failed, "removed": removed})
