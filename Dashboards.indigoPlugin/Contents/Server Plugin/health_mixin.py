#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    health_mixin.py
# Description: The System Health page's server side: Mac vitals, storage, services
#              and the device-health census.
#              Split out of plugin.py in v3.32.0; Plugin inherits it.
# Author:      CliveS & Claude Opus 5.5; Claude Opus 5.6 (1.1)
# Date:        24-12-2026
# Version:     1.2 (3.115.0: the history's kind and age, the setup check, true counts, and a
#              door or window sensor that has gone silent)
#              1.1 (F-173: what does not answer; F-174: what is marked not used)

try:
    import indigo
except ImportError:
    pass

import json
import os
import re
import shutil
import time
from datetime import datetime, timezone

from dash_common import clean_contact_silent
from dash_util import as_bool01
from plugs_mixin import plug_answering

# Presence gate, shared with Device Health Monitor. A device that leaves with the
# household (the car battery monitor drops off the network whenever the car is
# driven) is out of contact while someone is away, so the page says that rather
# than "unreachable". Same file Device Health Monitor reads, written by hand; absent
# means no gate. Keep parse_presence_gated and presence_gate_away in step with
# DeviceHealthMonitor's copies (tests/test_presence_gate.py pins the rule here).
PRESENCE_GATED_FILE = os.path.expanduser(
    "~/Documents/Indigo/DeviceHealthMonitor/presence_gated.json"
)
PRESENCE_STATES     = ("home", "away")
AWAY_WITH_HOUSEHOLD = "out of contact while someone is away"

# The word some plugins put in errorState for a device they cannot reach (ShellyDirect,
# Shelly Gen 1). On every page that is "not answering" and no error (DashTile.unknownReason).
OUT_OF_REACH = "unreachable"


def parse_presence_gated(data):
    """{device id: [presence device ids]} from presence_gated.json.

    A bad entry is skipped, so that device keeps its plain verdict (fail towards alerting).
    """
    by_id = {}
    if not isinstance(data, list):
        return by_id
    for entry in data:
        try:
            by_id[int(entry["id"])] = [int(p) for p in entry["presence_ids"]]
        except (KeyError, TypeError, ValueError):
            continue
    return by_id


def presence_gate_away(states):
    """True only when every presence reading is home or away and at least one is away.

    A missing, unknown or unreadable reading keeps the plain "unreachable" label.
    """
    if not states or any(s not in PRESENCE_STATES for s in states):
        return False
    return "away" in states


# ── a door or window sensor that has gone silent ─────────────────────────────
# silentHours in dashboards-controls.js, word for word: that one draws the row on
# Home and Night check, this one tells Health. tests/lib/contact_silence_cases.json
# is put to both.
_NOT_CONTACT_TYPE = re.compile(r"leak|water|motion|movement|presence|occupancy", re.I)
_NOT_CONTACT_NAME = re.compile(r"(^|[^a-z])(leak|water|motion|movement|presence|occupancy)"
                               r"(?:s|es|ed|ing|sensors?|detectors?|leaks?|leaking)?([^a-z]|$)", re.I)
_CONTACT_NAME     = re.compile(r"(^|[^a-z])(contact|window|door)([^a-z]|$)", re.I)


def is_contact(dev):
    """Is this a door or window sensor? By its type, or by a contact state and its name."""
    typ, name = str(getattr(dev, "deviceTypeId", "") or ""), str(dev.name or "")
    if re.search("contact", typ, re.I):
        return True
    if _NOT_CONTACT_TYPE.search(typ) or _NOT_CONTACT_NAME.search(name):
        return False
    return "contact" in dev.states and bool(_CONTACT_NAME.search(name))


def contact_heard_at(dev, limits, now):
    """When a door or window sensor was last heard (epoch), if that is longer ago
    than its limit; else None. Its last state stays for good, so a frozen
    "Closed" passes every other test. limits: clean_contact_silent's reply."""
    if not is_contact(dev):
        return None
    limit = limits["byDevice"].get(str(dev.id), limits["hours"])
    if limit <= 0:
        return None
    said = dev.states.get("lastSeen")
    if not said or isinstance(said, bool):          # nought is a sensor not heard yet, not a time in 1970
        return None
    try:
        seen = said / 1000 if isinstance(said, (int, float)) else datetime.fromisoformat(str(said or "").strip()).timestamp()
    except (ValueError, OverflowError, OSError):
        return None
    return seen if now - seen > limit * 3600 else None


# ── the setup check, in words for the page ───────────────────────────────────
# What _setup_checks finds is told on the Health page too. Its own `detail` holds
# folders and addresses, for the log alone, so a check is worded here instead:
# (its name on the page, what it says when it passed, and what to do when not).
_ABSENT = "Not installed, and not needed. "
SETUP_WORDS = {
    "Config source": ("Settings", "Kept by the Settings page.",
                      "What was saved could not be read when the plugin started, so nothing can be saved now. "
                      "The Indigo log names the file. Put it right, then restart the plugin."),
    "Indigo API URL": ("The server's address", "The pages know where the server is.",
                       "The pages do not know where the server is. Choose Plugins, Dashboards, Configure in Indigo and set it."),
    "API key": ("The server's key", "The plugin has it.",
                "There is no key, so no page can read the house. Choose Plugins, Dashboards, Configure in Indigo and set it."),
    "Public pages dir writable": ("The folder of pages", "The plugin can write in it.",
                                  "The plugin cannot write in it. Give the account that runs Indigo the right to, then restart the plugin."),
    "config.js written": ("The pages' own settings", "Saved where the pages can read them.",
                          "Not written, so a page does not know the house. Restart the Dashboards plugin."),
    "Liveness stamp beating": ("The plugin's heartbeat", "The plugin is awake.",
                               "It has stopped, so a page cannot tell that the plugin is restarting. Restart the Dashboards plugin."),
    "Cameras configured": ("Cameras", "Read from Settings.", "Set them up on the Cameras part of Settings."),
    "go2rtc running": ("Camera video", "Running.",
                       "Its helper, go2rtc, is not running or keeps stopping. The Indigo log says why."),
    "Camera credentials": ("Camera login", "The plugin has one.", "No camera login is set. Choose Plugins, Dashboards, Configure in Indigo."),
    "ffmpeg found": ("ffmpeg", "Installed.",
                     "Not installed. Camera video needs it: type brew install ffmpeg in Terminal."),
    "Room folders": ("Rooms", "Found among Indigo's device folders.",
                     "None of the rooms chosen is a device folder in Indigo. Tick yours under Rooms in Settings."),
    "SigenEnergyManager": ("Sigenergy Energy Manager", "Installed, so Energy and Money are shown.",
                           _ABSENT + "Energy and Money are left out."),
    "SQL Logger history": ("The history", "Kept by SQL Logger.",
                           _ABSENT + "The History page and the charts of a device need the SQL Logger plugin."),
    "Script Ticker": ("Script Ticker", "Running, and it runs the companion scripts.",
                      "Not running, and not needed. Dashboards runs the companion scripts itself."),
}
_SCRIPT_WORDS = ("Installed.", _ABSENT + "It is one of the companion scripts.")
_NEW_CHECK_WORDS = ("Passed.", "Choose Plugins, Dashboards, Test Dashboards Setup in Indigo: the log says more.")


def setup_words(label, ok, optional, instead=None):
    """One finding of _setup_checks as the page tells it. `instead`: what to say
    of one that did not pass, where its own words would not be true of it."""
    name, well, wrong = SETUP_WORDS.get(label) or (
        (label,) + (_SCRIPT_WORDS if label.endswith(".py") else _NEW_CHECK_WORDS))
    return {"label": name, "ok": ok, "optional": optional, "say": well if ok else instead or wrong}


class HealthMixin:
    # -----------------------------------------------------------------------
    # System-health endpoint — Mac vitals + storage + device-health census.
    # Powers system-health.html. Everything is computed server-side in ONE
    # round-trip because a browser can't read host stats (disk/RAM/swap) or
    # the SQL history DB size, and shipping ~190 devices' full JSON over the
    # reflector just to count them would be wasteful. Bearer-authed by IWS.
    # -----------------------------------------------------------------------
    def handleSystemHealth(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/systemHealth/
        Returns {mac, storage, devices, services, setup}. No request params. Each
        section is computed defensively so one failure degrades to a partial answer."""
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused
        # Off the dispatch path (v3.19.0). Measured at 262 ms worst of three on
        # 18-09-2026: subprocess.run for the Mac vitals, os.walk and os.scandir
        # for the storage breakdown. None of it is wrong; none of it belongs on
        # the thread that serves every dashboard in the house.
        state, payload = self._offpath_get(
            "systemhealth", self._system_health_payload, self.SYSTEM_HEALTH_TTL,
            wait=self.SYSTEM_HEALTH_WAIT)
        if state == "fresh":
            return self._evo_reply(payload)
        if state == "failed":
            return self._evo_reply({"ok": False, "error": payload}, status=500)
        return self._evo_reply(
            {"ok": False, "pending": True,
             "error": "system health is still being gathered — try again shortly"},
            status=503)

    def _system_health_payload(self):
        """The five collectors, on an off-path worker. Each section is computed
        defensively so one failure degrades to a partial answer rather than
        losing the page — which is why this never raises and the pool therefore
        never records a failure for it."""
        out = {"ok": True, "now": time.time()}
        for key, fn in (("mac",      self._mac_vitals),
                        ("storage",  self._storage_breakdown),
                        ("devices",  self._device_health),
                        ("services", self._service_health),
                        ("setup",    self._setup_health)):
            try:
                out[key] = fn()
            except Exception as exc:
                self.logger.warning(f"[SystemHealth] {key} section failed: {exc}")
                out[key] = {"error": str(exc)}
        return out

    def _setup_instead(self):
        """{label: words} where a check that did not pass has more than one reason."""
        history, out = self._history_kind(), {}
        if history["backend"] == "postgresql":
            out["SQL Logger history"] = ("In PostgreSQL, which is not asked here. Choose Plugins, Dashboards, "
                                         "Test History Connection in Indigo: the log says how it is.")
        elif history["quiet_days"]:
            days = history["quiet_days"]
            out["SQL Logger history"] = ("The file is there, but nothing has been written to it for "
                                         f"{days} day{'' if days == 1 else 's'}.")
        if self._scripts_run_by()[0].startswith("nobody"):
            out["Script Ticker"] = ("Not running, and not needed. Dashboards waits a minute, then runs the "
                                    "companion scripts itself.")
        return out

    def _setup_health(self):
        """What Test Dashboards Setup finds, in words for the page. Asked afresh with
        the rest of the answer, so that no two parts of it are of different moments.
        {ok, passed, of, checks: [{label, ok, optional, say}]}. An optional thing
        that is absent is left out of the tally, as in the menu. Neither a check's
        own detail nor the words of a failure are sent: both can hold an address."""
        try:
            instead = self._setup_instead()
            checks = [setup_words(label, bool(ok), bool(optional), instead.get(label))
                      for label, ok, _detail, optional in self._setup_checks()]
        except Exception as exc:
            self.logger.warning(f"[SystemHealth] setup section failed: {exc}")
            return {"error": "the setup could not be checked"}
        counted = [c for c in checks if c["ok"] or not c["optional"]]
        passed = sum(c["ok"] for c in counted)
        return {"ok": passed == len(counted), "passed": passed, "of": len(counted), "checks": checks}

    def _history_kind(self):
        """{"backend": "sqlite" | "postgresql" | "none", "gb": size or None,
        "quiet_days": whole days since anything was written, 0 while it is}.
        A PostgreSQL database is not asked: its size and age are not known here."""
        try:
            hist = self._history()
        except Exception as exc:
            self.logger.debug(f"[SystemHealth] no history: {exc}")
            return {"backend": "none", "gb": None, "quiet_days": 0}
        if hist.backend != "sqlite":
            return {"backend": "postgresql", "gb": None, "quiet_days": 0}
        try:
            size = os.path.getsize(hist.sqlite_path)
        except (OSError, TypeError):
            return {"backend": "none", "gb": None, "quiet_days": 0}
        days = int((hist.source_age_seconds() or 0) // 86400) if hist.stale_note() else 0
        return {"backend": "sqlite", "gb": round(size / 1e9, 3), "quiet_days": days}

    @staticmethod
    def _memory_pressure(ram, level):
        """normal / elevated / high / unknown for the Memory gauge.

        macOS's own verdict where it gives one (kern.memorystatus_vm_pressure_level:
        1 normal, 2 warning, 4 critical). The old rule judged swap against
        fixed figures chosen for an 8 GB Mac mini (400 MB elevated, 1.5 GB
        high), so the 64 GB server read "elevated" with 1.1 GB of swap and
        half its memory free (review 26-11-2026). Without a verdict from macOS
        the swap figures are scaled to the memory fitted. Nothing measured is
        "unknown", never "normal"."""
        if "used_pct" not in ram:
            return "unknown"
        if level == 4:
            return "high"
        if level == 2:
            return "elevated"
        if level == 1:
            return "normal"
        total_mb = float(ram.get("total_gb") or 8) * 1024
        up = ram.get("used_pct", 0)
        swu = ram.get("swap_used_mb", 0)
        if swu >= max(1500, total_mb * 0.18) or up >= 92:
            return "high"
        if swu >= max(400, total_mb * 0.05) or up >= 82:
            return "elevated"
        return "normal"

    def _service_health(self):
        """This plugin's own background services (v2.33.0) — the page can then
        say whether the camera pipeline is actually alive, not just assumed."""
        go2 = getattr(self, "_go2rtc_proc", None)
        px  = getattr(self, "_proxy_server", None)
        return {
            # Info.plist, which is what Indigo shows (v3.25.0) — the constant can lag it.
            "plugin_version": getattr(self, "pluginVersion", None) or "",
            "go2rtc":         bool(go2 is not None and go2.poll() is None),
            # Up at this moment is not the whole answer: one that keeps stopping
            # is up now and then (F-136).
            "go2rtc_failing": bool(getattr(self, "_go2rtc_failing", False)),
            "proxy":          bool(px is not None),
            "cameras":        len(self.cameras),
        }

    def _mac_vitals(self):
        """Host vitals: disk, RAM (+swap), load, uptime, OS/Python. RAM total
        comes from os.sysconf (authoritative, no subprocess); the breakdown
        from vm_stat. subprocess uses ABSOLUTE binary paths — the plugin-host
        PATH omits /usr/sbin, so a bare 'sysctl' raises FileNotFoundError."""
        import platform
        import subprocess

        def _sh(args):
            try:
                # UTF-8 said outright (review 24-09-2026): text=True alone decodes
                # with the host's locale, which is ASCII in an Indigo host, so one
                # non-ASCII byte blanked the field.
                return subprocess.run(args, capture_output=True, text=True,
                                      encoding="utf-8", errors="replace",
                                      timeout=5).stdout.strip()
            except Exception:
                return ""

        out = {
            "hostname": platform.node(),
            "macos":    platform.mac_ver()[0] or "",
            "python":   platform.python_version(),
            "arch":     platform.machine(),
            "cores":    os.cpu_count() or 0,
        }
        try:
            out["indigo"] = str(indigo.server.version)
            out["api"]    = str(indigo.server.apiVersion)
        except Exception:
            pass
        try:
            l1, l5, l15 = os.getloadavg()
            out["load"] = [round(l1, 2), round(l5, 2), round(l15, 2)]
        except Exception:
            out["load"] = []
        try:
            du = shutil.disk_usage("/")
            out["disk"] = {
                "total_gb": round(du.total / 1e9, 1),
                "used_gb":  round(du.used / 1e9, 1),
                "free_gb":  round(du.free / 1e9, 1),
                "used_pct": round(du.used / du.total * 100, 1),
            }
        except Exception:
            out["disk"] = {}

        ram = {}
        try:
            total = os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES")
            vm = _sh(["/usr/bin/vm_stat"])
            m = re.search(r"page size of (\d+) bytes", vm)

            def _pg(label):
                mm = re.search(rf"{re.escape(label)}:\s+(\d+)\.", vm)
                return int(mm.group(1)) if mm else None

            # "Memory Used" as Activity Monitor reports it: app (active) +
            # wired + compressed. Free/inactive/speculative are reclaimable.
            counts = [_pg("Pages active"), _pg("Pages wired down"),
                      _pg("Pages occupied by compressor")]
            if not m or any(c is None for c in counts):
                # vm_stat gave nothing usable (it times out on a starved Mac).
                # That is "not measured", which used to be worked through as
                # 0 GB used, 0%, and a verdict of "normal" (review 26-11-2026).
                raise ValueError("vm_stat gave no page counts")
            used = sum(counts) * int(m.group(1))
            # RAM in binary GiB (2**30) — the convention the hardware is sold
            # in. The old decimal /1e9 made an 8 GB Mac mini report "8.6 GB
            # total". Disk stays decimal (matches Finder/Apple SSD specs).
            ram = {
                "total_gb": round(total / 2**30, 1),
                "used_gb":  round(used / 2**30, 1),
                "free_gb":  round(max(0, total - used) / 2**30, 1),
                "used_pct": round(used / total * 100, 1) if total else 0,
            }
            sw = _sh(["/usr/sbin/sysctl", "-n", "vm.swapusage"])
            st = re.search(r"total = ([\d.]+)M", sw)
            su = re.search(r"used = ([\d.]+)M", sw)
            if st:
                ram["swap_total_mb"] = round(float(st.group(1)))
            if su:
                ram["swap_used_mb"] = round(float(su.group(1)))
        except Exception:
            try:
                ram = {"total_gb": round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 2**30, 1)}
            except Exception:
                ram = {}
        level = None
        try:
            level = int(_sh(["/usr/sbin/sysctl", "-n", "kern.memorystatus_vm_pressure_level"]))
        except (TypeError, ValueError):
            level = None
        ram["pressure"] = self._memory_pressure(ram, level)
        out["ram"] = ram

        out["uptime_text"] = ""
        try:
            up_txt = _sh(["/usr/bin/uptime"])
            mm = re.search(r"\bup\s+(.+?),\s+\d+\s+user", up_txt)
            out["uptime_text"] = mm.group(1).strip() if mm else up_txt
        except Exception:
            pass
        try:
            bt = _sh(["/usr/sbin/sysctl", "-n", "kern.boottime"])
            mm = re.search(r"sec\s*=\s*(\d+)", bt)
            if mm:
                out["boot_epoch"] = int(mm.group(1))
        except Exception:
            pass
        return out

    def _storage_breakdown(self):
        """SQL history DB size (the dominant, actionable chunk of a near-full
        disk) plus the biggest items in the Logs dir. Cached for 5 minutes so
        the 30 s page poll doesn't re-walk the tree every tick; the history's own
        line is asked each time, as the setup check asks it."""
        cache = getattr(self, "_storage_cache", None)
        nowm = time.time()
        if cache and (nowm - cache[0]) < 300:
            return {**cache[1], "history": self._history_kind()}
        base = indigo.server.getInstallFolderPath()
        logs = os.path.join(base, "Logs")
        sqlp = os.path.join(logs, "indigo_history.sqlite")
        out = {
            "sql_history_gb":   round(os.path.getsize(sqlp) / 1e9, 2) if os.path.exists(sqlp) else 0.0,
            "sql_history_path": sqlp,
            "history":          self._history_kind(),
            "logs_total_gb":    0.0,
            "top_items":        [],
        }
        items = []
        try:
            with os.scandir(logs) as it:
                for e in it:
                    try:
                        if e.is_file(follow_symlinks=False):
                            sz = e.stat(follow_symlinks=False).st_size
                            is_dir = False
                        else:
                            sz = 0
                            for root, _dirs, files in os.walk(e.path):
                                for f in files:
                                    try:
                                        sz += os.path.getsize(os.path.join(root, f))
                                    except OSError:
                                        pass
                            is_dir = True
                        items.append((e.name, sz, is_dir))
                    except OSError:
                        pass
        except OSError:
            pass
        out["logs_total_gb"] = round(sum(s for _n, s, _d in items) / 1e9, 2)
        items.sort(key=lambda x: -x[1])
        out["top_items"] = [
            {"name": n, "gb": round(s / 1e9, 2), "dir": d}
            for n, s, d in items[:6] if s > 50e6   # only items over ~50 MB
        ]
        self._storage_cache = (nowm, out)
        return out

    @staticmethod
    def _battery_pct(dev):
        """Battery reading for a device, covering the estate's three battery
        idioms: the native batteryLevel property (Z-Wave etc.), the z2m custom
        `battery` state (guarded >0 — mains z2m devices report 0), and the
        boolean `batteryLow` alarm. Returns (pct_or_None, alarm_bool) — the
        same coverage as overview.html's batteryInfo(), which caught a 1%
        sensor the native-only check missed."""
        bl = getattr(dev, "batteryLevel", None)
        if isinstance(bl, (int, float)) and not isinstance(bl, bool):
            return int(bl), False
        try:
            states = dev.states
        except Exception:
            return None, False
        try:
            bf = float(states.get("battery"))
            if bf > 0:
                return int(bf), False
        except (TypeError, ValueError):
            pass
        if str(states.get("batteryLow", "")).strip().lower() in ("true", "on", "yes", "1"):
            return None, True
        return None, False

    # One rule for a low battery, used by Home and System health. A valve that
    # flips between 20% and 50% stays listed: the lowest reading of the last two
    # days holds until the battery reads 80% or more (a new one).
    _BATT_HOLD_HOURS = 48
    _BATT_NEW_PCT    = 80
    _BATT_SETTLE_SEC = 300     # a reading replaced sooner than this is noise

    @staticmethod
    def _battery_col(cols, native):
        """The SQL Logger column that holds what _battery_pct reads, or None."""
        names = ("batterylevel", "battery") if native else ("battery",)
        return next((c for c in names if c in cols), None)

    def _battery_history(self, hist, conn, dev_id, native, since):
        """[(epoch, pct)] from SQL Logger, oldest first: the reading standing at
        `since` and every one logged after it. Ranged by id, never a scan."""
        col = self._battery_col(hist.column_names(conn, dev_id), native)
        if not col:
            return []
        table = f"device_history_{dev_id}"
        b = self._rowid_for_ts(conn, table, datetime.fromtimestamp(
            since, timezone.utc).strftime("%Y-%m-%d %H:%M:%S"))
        if b is None:
            return []
        sel = f'SELECT {hist.epoch()}, "{col}" FROM "{table}" '
        known = f'"{col}" IS NOT NULL AND CAST("{col}" AS TEXT) != \'\''
        carry = conn.execute(
            sel + f'WHERE id >= ? AND id < ? AND {known} ORDER BY id DESC LIMIT 1',
            (max(0, b - 60000), b)).fetchall()
        rows = conn.execute(
            sel + f'WHERE id >= ? AND {known} ORDER BY id', (b,)).fetchall()
        out = []
        for at, value in list(carry) + list(rows):
            try:
                out.append((float(at), float(value)))
            except (TypeError, ValueError):
                pass
        return out

    @staticmethod
    def _stood(readings):
        """Drop a reading replaced within a few minutes. A Zigbee device writes 0
        for under a second when it is first made."""
        last = len(readings) - 1
        return [r for i, r in enumerate(readings)
                if i == last or readings[i + 1][0] - r[0] >= HealthMixin._BATT_SETTLE_SEC]

    @staticmethod
    def _held_low(readings, now_pct, threshold):
        """The low reading still standing against a battery, or None."""
        held = None
        values = [p for _at, p in HealthMixin._stood(readings)] + [now_pct]
        for p in values:
            if p <= threshold:
                held = p if held is None else min(held, p)
            elif p >= HealthMixin._BATT_NEW_PCT:
                held = None
        return held

    def _low_batteries(self, threshold, told=None):
        """[{id, name, plugin, battery, now, alarm}] for every enabled device
        whose battery is low. `battery` is the lowest reading still standing
        and `now` the current one. Without history the current one decides,
        and `told` (a dict) is given {"history": False}: a page must not then
        speak for the last two days."""
        since = time.time() - self._BATT_HOLD_HOURS * 3600
        told = {} if told is None else told
        told["history"] = True
        hist = conn = None
        try:
            hist = self._history()
            conn = hist.connect()
            if hist.stale_note():           # nothing written to it for a day or more
                told["history"] = False
        except Exception as exc:
            told["history"] = False
            self.logger.debug(f"[Battery] no history: {exc}")
        out = []
        try:
            for d in indigo.devices:
                if self._not_used(d) or not d.enabled:
                    continue
                now_pct, alarm = self._battery_pct(d)
                held = None
                if now_pct is not None:
                    readings = []
                    if conn is not None:
                        native = getattr(d, "batteryLevel", None) is not None
                        try:
                            readings = self._battery_history(hist, conn, d.id, native, since)
                        except Exception as exc:
                            told["history"] = False
                            self.logger.debug(f"[Battery] history of {d.id}: {exc}")
                    held = self._held_low(readings, now_pct, threshold)
                if held is None and not alarm:
                    continue
                out.append({"id": d.id, "name": d.name,
                            "plugin": d.pluginId or "(native/built-in)",
                            "battery": None if held is None else int(held),
                            "now": now_pct, "alarm": alarm})
        finally:
            if conn is not None:
                conn.close()
        # None battery = a batteryLow alarm with no % — sort those first (-1).
        out.sort(key=lambda x: x["battery"] if x["battery"] is not None else -1)
        return out

    def _low_battery_threshold(self):
        try:
            return int(self.pluginPrefs.get("healthLowBatteryPct", 20) or 20)
        except (TypeError, ValueError):
            return 20

    def handleLowBatteries(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/lowBatteries/
        Bearer-authed by IWS. Returns {ok, threshold, items, history, built,
        ageSec}. history is false when the last two days could not be read.
        Answers at once from a 5-minute cache and says {building: true} until
        the first build. A list past its five minutes is still sent while the
        next is built, so it says how old it is."""
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused

        def build():
            threshold = self._low_battery_threshold()
            told = {}
            items = self._low_batteries(threshold, told)
            return {"ok": True, "threshold": threshold, "built": time.time(),
                    "items": items, "history": told.get("history", True)}

        reply = self._offpath_swr(
            "lowbatt", build, ttl=300, fail_ttl=60,
            placeholder={"ok": True, "building": True, "items": []},
            on_fail=lambda d: {"ok": False, "items": [],
                               "error": f"batteries unavailable: {d}"})
        if "built" in reply:
            # Counted here, so a device with a wrong clock cannot misread it.
            reply = dict(reply, ageSec=int(time.time() - reply["built"]))
        return self._evo_reply(reply)

    def _presence_gated_map(self):
        """presence_gated.json read fresh each call. Any failure is no gate at all."""
        try:
            if not os.path.exists(PRESENCE_GATED_FILE):
                return {}
            with open(PRESENCE_GATED_FILE, "r", encoding="utf-8") as f:
                return parse_presence_gated(json.load(f))
        except Exception as exc:
            self.logger.error(f"Presence gate file unreadable, no gate applied: {exc}")
            return {}

    def _household_away(self, dev_id, gated):
        """True when a presence device for this device reads away, and every one reads."""
        pids = gated.get(dev_id)
        if not pids:
            return False
        states = []
        for pid in pids:
            try:
                states.append(indigo.devices[pid].states.get("presence"))
            except Exception:
                states.append(None)
        return presence_gate_away(states)

    def _machines_off(self):
        """{plug id: is its machine off?} for each plug whose machine is followed.
        A room's `appliances` in Settings pair the two: a meter, and the device
        that follows the machine's cycle. A fridge has a health and no cycle, so
        its plug is not among them."""
        off, extras = {}, getattr(self, "room_extras", None)
        for room in (extras.values() if isinstance(extras, dict) else ()):
            for one in ((room.get("appliances") if isinstance(room, dict) else None) or ()):
                try:
                    follows = indigo.devices[int(one["cycleId"])]
                    cycle = str(follows.states.get("cycleState") or "").strip().lower()
                    if follows.enabled and cycle:
                        off[int(one["monitorId"])] = cycle != "running"
                except Exception:
                    continue
        return off

    def _usual_silence(self, dev, gated, machines):
        """Why it is no news that a device does not answer, or "":
        "away"     it is out with somebody;
        "machine"  a plug that goes off at the wall with what it feeds: its
                   machine is followed and is not running, or its plugin has been
                   told that it may be offline (Shelly Direct's Suppress Offline
                   Alerts, which is there for such a plug);
        "told"     anything else whose plugin has been told so.
        A plug should answer in the middle of a wash, and one that must stay on
        always should."""
        if self._household_away(dev.id, gated):
            return "away"
        off = machines.get(dev.id)
        try:
            told = as_bool01((dev.globalProps.get(dev.pluginId) or {}).get("suppress_offline_alerts")) == 1
        except Exception:
            told = False
        if off is False or not (off or told) or dev.id in self._must_stay_on():
            return ""
        plug = dev.__class__.__name__ == "RelayDevice" and self._classify_device(dev) != "light"
        return "machine" if off or plug else "told"

    def _device_health(self):
        """Per-device alerts + per-plugin census, computed over the live IOM.
        'In error' uses dev.errorState; 'not answering' is a device that its
        plugin cannot reach, with errorState empty or saying no more than that,
        as the pages read it (F-173), or a door or window sensor not heard from
        for longer than its limit ("silent": True); 'quiet' uses lastChanged age (not a true
        comms probe — framed as such on the page) with a configurable threshold."""
        try:
            stale_hours = int(self.pluginPrefs.get("healthStaleHours", 48) or 48)
        except (TypeError, ValueError):
            stale_hours = 48
        low_batt_pct = self._low_battery_threshold()

        now = indigo.server.getTime()
        in_error, silent, stale = [], [], []
        census = {}
        gated = self._presence_gated_map()
        machines = self._machines_off()
        limits = clean_contact_silent((getattr(self, "cfg_store", None) or {}).get("contactSilent"))[0]
        total = enabled = not_used = 0
        # len() and iteration disagree: iteration skips unconfigured devices
        # (measured 209 vs 211 here). Publish both so the page can show the gap.
        try:
            known = len(indigo.devices)
        except Exception:
            known = None

        for d in indigo.devices:
            if self._not_used(d):
                not_used += 1
                continue
            total += 1
            is_on = bool(d.enabled)
            if is_on:
                enabled += 1
            pid = d.pluginId or "(native/built-in)"
            c = census.setdefault(pid, {"count": 0, "enabled": 0})
            c["count"] += 1
            if is_on:
                c["enabled"] += 1

            # A DISABLED device is left out of the error and low-battery lists
            # too (review 24-09-2026), as it always was from the quiet list: it
            # is off on purpose, its states are frozen, and one disabled with a
            # flat battery or an error sat on the attention page for good.
            es = (d.errorState or "").strip()
            if is_on and es and es.lower() != OUT_OF_REACH:
                away = self._household_away(d.id, gated)
                in_error.append({"id": d.id, "name": d.name, "plugin": pid,
                                 "error": AWAY_WITH_HOUSEHOLD if away else es, "error_state": es,
                                 "usual": "away" if away else ""})
            elif is_on and not plug_answering(d):
                last = None
                try:
                    if 0 <= (now - d.lastChanged).total_seconds() < 366 * 86400:
                        last = d.lastChanged.timestamp()
                except Exception:
                    pass
                silent.append({"id": d.id, "name": d.name, "plugin": pid, "last": last,
                               "usual": self._usual_silence(d, gated, machines)})
            elif is_on:
                heard = contact_heard_at(d, limits, now.timestamp())
                if heard is not None:
                    silent.append({"id": d.id, "name": d.name, "plugin": pid, "last": heard,
                                   "usual": self._usual_silence(d, gated, machines), "silent": True})

            bl, alarm = self._battery_pct(d)

            # "Quiet" only means something for BATTERY devices — silence from a
            # battery sensor can be a flat battery or a dropped mesh link. Mains
            # devices, virtuals and timers are legitimately quiet for days, and
            # some carry an unset/epoch lastChanged (a bogus multi-year age), so
            # they are excluded and implausible ages (>1yr) are dropped.
            if is_on and (alarm or bl is not None):
                try:
                    age_h = (now - d.lastChanged).total_seconds() / 3600.0
                    if stale_hours <= age_h <= 24 * 365:
                        stale.append({"id": d.id, "name": d.name, "plugin": pid,
                                      "age_hours": round(age_h, 1), "battery": bl,
                                      "alarm": alarm})
                except Exception:
                    pass

        plugins = []
        for pid, c in census.items():
            disp, running, plugin_enabled = pid, None, None
            try:
                p = indigo.server.getPlugin(pid)
                if p:
                    disp = p.pluginDisplayName or pid
                    # isRunning, NOT isEnabled (v2.95.1): a plugin that is
                    # enabled and has crashed reads True from isEnabled(), so
                    # this page — the one built to say something is down —
                    # showed a dead device-owning plugin as healthy for 20 h
                    # during the ShellyDirect outage of 16-17 Aug. Both are
                    # returned so the page can tell "stopped" (red) from
                    # "disabled on purpose" (grey). NB getPlugin() of an
                    # unknown id does not raise — it reads all-False — so a
                    # built-in pseudo-id keeps None rather than a false red.
                    if p.isInstalled():
                        running = bool(p.isRunning())
                        plugin_enabled = bool(p.isEnabled())
            except Exception:
                pass
            plugins.append({"plugin": pid, "name": disp, "count": c["count"],
                            "enabled": c["enabled"], "running": running,
                            "pluginEnabled": plugin_enabled})

        in_error.sort(key=lambda x: (bool(x["usual"]), x["name"].lower()))
        silent.sort(key=lambda x: (bool(x["usual"]), x["name"].lower()))
        told = {}
        low_batt = self._low_batteries(low_batt_pct, told)
        stale.sort(key=lambda x: -x["age_hours"])
        plugins.sort(key=lambda x: (-x["count"], x["name"].lower()))

        return {
            "total":        total,
            "not_used":     not_used,
            "known":        known,
            "enabled":      enabled,
            "disabled":     total - enabled,
            "stale_hours":  stale_hours,
            "low_batt_pct": low_batt_pct,
            "low_batt_history": told.get("history", True),
            # A list is cut at 50; its count is not. `usual` is how many of those are
            # as they should be, so the rest is what needs a look.
            "in_error":     in_error[:50],
            "in_error_count": len(in_error),
            "in_error_usual": sum(bool(x["usual"]) for x in in_error),
            "not_answering": silent,
            "not_answering_count": len(silent),
            "not_answering_usual": sum(bool(x["usual"]) for x in silent),
            "low_battery":  low_batt[:50],
            "low_battery_count": len(low_batt),
            "stale":        stale[:30],
            "stale_count":  len(stale),
            "by_plugin":    plugins,
        }
